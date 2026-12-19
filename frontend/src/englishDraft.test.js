import {test} from 'node:test'
import assert from 'node:assert/strict'
import React,{act} from 'react'
import {JSDOM} from 'jsdom'
import {createServer} from 'vite'

for(const editor of ['pattern','story']){
  test('one action creates English '+editor+' with no extra AWS calls on reopen',async t=>{
    const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/'})
    Object.assign(globalThis,{window,document:window.document,FormData:window.FormData,IS_REACT_ACT_ENVIRONMENT:true})
    window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
    window.HTMLMediaElement.prototype.pause=()=>{}
    const server=await createServer({server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
    t.after(()=>server.close())
    const knitting=editor==='pattern'
    const text=knitting?'दो सीधे दो उल्टे':'बर्फ गिरी। चाय बनी। तारे दिखे।'
    const clips=[],actions=[]
    globalThis.fetch=async(url,opts={})=>{
      const reply=data=>({ok:true,json:async()=>data})
      if(url==='/api/cloud') return reply({enabled:true,region:'ap-south-1',bedrock:{region:'ap-south-1',label:'APAC via Mumbai'}})
      if(url==='/api/clips'&&!opts.method)return reply([...clips])
      if(url===(knitting?'/api/clips':'/api/notes')){
        clips.push({id:'entry',mode:opts.body.get('mode'),bytes:knitting?5:0,
          mime:knitting?'audio/webm':'text/markdown',title:opts.body.get('title')})
        return reply({id:'entry'})
      }
      if(url.endsWith('/transcribe')){
        actions.push(opts.body.get('language'))
        clips[0].state='DONE'
        return reply({state:'DONE'})
      }
      if(url.endsWith('/'+editor))return reply({source:knitting&&!clips[0].state?'':text})
      if(url.endsWith('/check'))return reply([{end:26,message:'26 out'}])
      if(url.endsWith('/english-'+editor+'?region=ap-south-1')){
        actions.push(opts.headers['X-Andaaz-Action'])
        assert.equal(JSON.parse(opts.body).text,text)
        return reply(knitting?{text,yarn:'Wool',needles:'',gauge:'',finish:'',rows:[{label:'Row 1',stitches:'K2 P2',repeats:6}]}:
          {text,title:'Winter',pages:['Snow fell.','Tea was served.','Stars appeared.'].map(body=>({body,scene:'snow',quote:'source',fictional:false}))})
      }
      throw Error(url)
    }
    await act(async()=>{await server.ssrLoadModule('/src/main.jsx')})
    await act(async()=>document.querySelectorAll('.tabs button')[knitting?1:2].click())
    if(knitting){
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
    assert.match(submit.textContent,/Create English/)
    await act(async()=>submit.click())
    const expected=knitting?['hi-IN','bedrock']:['bedrock']
    assert.deepEqual(actions,expected)
    if(knitting)assert.equal(document.querySelector('dialog[open] input[placeholder="K2 P2"]').value,'K2 P2')
    else assert.equal(document.querySelector('dialog[open] .folio p').textContent,'Snow fell.')
    document.querySelector('dialog[open]').open=false
    await act(async()=>document.querySelector('.launch').click())
    assert.deepEqual(actions,expected)
    if(knitting)await act(async()=>new Promise(resolve=>setTimeout(resolve,300)))
  })
}
