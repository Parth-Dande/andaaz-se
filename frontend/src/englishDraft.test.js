import {test} from 'node:test'
import assert from 'node:assert/strict'
import React,{act} from 'react'
import {JSDOM} from 'jsdom'
import {renderBook} from './bookExport.js'
import {createServer} from 'vite'

for(const [editor,audio,long,bridge] of [['story',true,false],['story',false,false],['story',false,true],['story',true,true,true]]){
  test((long?'six pages ':'')+(audio?'review audio before creating ':'notes create ')+editor+' with no extra AWS calls on reopen',async t=>{
    const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/'})
    Object.assign(globalThis,{window,document:window.document,FormData:window.FormData,IS_REACT_ACT_ENVIRONMENT:true})
    window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
    window.HTMLMediaElement.prototype.pause=()=>{}
    const server=await createServer({server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
    t.after(()=>server.close())
    if(bridge)globalThis.Image=class {async decode(){}}
    const text='बर्फ गिरी। चाय बनी। तारे दिखे।'
    const passages=['Snow fell.','Tea was served.','Stars appeared.']
    if(long)passages.push('A bird flew.','It sang.','Dawn came.')
    const clips=[],actions=[]
    let saved
    globalThis.fetch=async(url,opts={})=>{
      const reply=data=>({ok:true,json:async()=>data})
      if(url==='/api/budget')return reply({remaining:9.50,limit:10})
      if(url==='/api/cloud') return reply({enabled:true,region:'ap-south-1',bedrock:{region:'ap-south-1',label:'APAC via Mumbai'}})
      if(url==='/api/clips'&&!opts.method)return reply([...clips])
      if(url===(audio?'/api/clips':'/api/notes')){
        clips.push({id:'entry',mode:opts.body.get('mode'),bytes:audio?5:0,
          mime:audio?'audio/webm':'text/markdown',title:opts.body.get('title')})
        return reply({id:'entry'})
      }
      if(url.endsWith('/transcribe')){
        actions.push(opts.body.get('language'))
        clips[0].state='DONE'
        return reply({state:'DONE'})
      }
      if(url.includes('/illustrations?')){
        actions.push('art')
        assert.equal(opts.headers['X-Andaaz-Action'],'bedrock')
        const request=JSON.parse(opts.body)
        assert.deepEqual(request.pages,passages)
        assert.equal(request.cover,true)
        assert.equal(request.current,undefined)
        if(audio)return {ok:false,status:502,json:async()=>({detail:'Invalid drawing.'})}
        return reply({artwork:{environment:'winter',cast:[],scenes:request.pages.slice(0,1).map((description,i)=>({
          page:i+1,description,light:i===2?'night':'day',place:'snow',sky:'#abcdef',ground:'#ffeedd',
          objects:[{kind:['snowman','cup','star','bird','tree','sun'][i],x:300,y:350,w:100,h:100,color:'#eda438'}],
          actors:[],paths:[]}))}})
      }
      if(url.endsWith('/'+editor)){
        if(opts.method==='PUT'){
          saved=JSON.parse(opts.body)
          return reply({saved:true})
        }
        return reply({source:audio&&!clips[0].state?'':text,draft:saved})
      }
      if(url.split('&job=')[0].endsWith('/english-'+editor+'?region=ap-south-1')){
        actions.push(opts.headers['X-Andaaz-Action'])
        assert.equal(JSON.parse(opts.body).text,text)
        return reply({text,title:'Winter',pages:passages.map(body=>({body,scene:bridge?'bridge':'snow',quote:'source',fictional:false}))})
      }
      throw Error(url)
    }
    await act(async()=>{await server.ssrLoadModule('/src/main.jsx')})
    await act(async()=>document.querySelectorAll('.tabs button')[1].click())
    if(bridge){
      const heading=document.querySelector('input[name=title]')
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(heading,'Half Built Bridge')
      await act(async()=>heading.dispatchEvent(new window.Event('input',{bubbles:true})))
    }
    if(audio){
      const file=document.querySelector('input[type=file]')
      Object.defineProperty(file,'files',{value:[new File(['audio'],'voice.webm',{type:'audio/webm'})]})
      await act(async()=>file.dispatchEvent(new window.Event('change',{bubbles:true})))
    }else{
      await act(async()=>document.querySelector('.alternatives button:last-child').click())
      const area=document.querySelector('form textarea')
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(area,text)
      await act(async()=>area.dispatchEvent(new window.Event('input',{bubbles:true})))
    }
    assert.deepEqual(actions,[])
    const submit=document.querySelector('form .save')
    assert.match(submit.textContent,audio?/Transcribe audio/:/Create English/)
    await act(async()=>submit.click())
    if(audio){
      assert.deepEqual(actions,['hi-IN'])
      assert.equal(document.querySelector('dialog[open] .sourceWords textarea').value,text)
      await act(async()=>document.querySelector('dialog[open] .englishDraft button').click())
    }
    const expected=bridge?['hi-IN','bedrock']:audio?['hi-IN','bedrock','art']:['bedrock','art']
    assert.deepEqual(actions,expected)
    assert.equal(saved.pages.length,passages.length)
    assert.equal(document.querySelector('dialog[open] .folio p').textContent,'Snow fell.')
    if(bridge){
      const sources=[...document.querySelectorAll('.printBook .bridgeScene img')].map(img=>img.getAttribute('src'))
      assert.deepEqual(sources,Array.from({length:6},(_,i)=>'/bridge/'+(i+1)+'.jpg'))
      assert.equal(document.querySelector('.artTools'),null)
    }else if(audio){
      assert.match(document.querySelector('.artStatus').textContent,/Invalid drawing/)
      assert.equal(document.querySelector('dialog[open] .folio svg').getAttribute('viewBox'),'0 0 600 320')
    }else{
      const root=document.querySelector('.printBook')
      const drawings=root.querySelectorAll('svg[viewBox="0 0 800 600"]')
      assert.equal(drawings.length,1)
      assert.deepEqual([...drawings].map(d=>d.getAttribute('aria-label')),passages.slice(0,1))
      const html=await renderBook(root,'Winter')
      const doc=new JSDOM(html).window.document
      assert.equal(doc.querySelectorAll('section svg').length,passages.length)
      assert.equal(doc.querySelectorAll('script,image,foreignObject,iframe,use,audio,video').length,0)
      for(const element of doc.querySelectorAll('[fill^="url"]')){
        const id=element.getAttribute('fill').slice(5,-1)
        assert.ok(element.closest('svg').querySelector('[id="'+id+'"]'))
      }
      assert.doesNotMatch(html,/बर्फ|\/api\//)
      const selector=document.querySelector('select[aria-label="Illustration"]')
      selector.value='tea'
      await act(async()=>selector.dispatchEvent(new window.Event('change',{bubbles:true})))
      assert.equal(document.querySelector('dialog[open] .folio svg').getAttribute('viewBox'),'0 0 600 320')
    }
    document.querySelector('dialog[open]').open=false
    await act(async()=>document.querySelector('.launch').click())
    assert.deepEqual(actions,expected)
  })
}
