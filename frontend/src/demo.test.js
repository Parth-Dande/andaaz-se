import {test} from 'node:test'
import assert from 'node:assert/strict'
import React,{act} from 'react'
import {JSDOM} from 'jsdom'
import {createServer} from 'vite'

test('public demo follows the original voice note and opens without the API',async t=>{
  const {window}=new JSDOM('<div id="root"></div>',{url:'https://example.org/story/'})
  Object.assign(globalThis,{window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true})
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false}
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected backend call')})
  const server=await createServer({mode:'showcase',base:'./',server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  await act(async()=>server.ssrLoadModule('/src/main.jsx'))
  const voice=document.querySelector('dialog[open] audio')
  assert.ok(voice.src.endsWith('/bridge/narration.m4a'))
  const visible=()=>document.querySelector('.demoArt img:not([hidden])')
  for(const [i,start] of [0,16,33,55,58,71].entries()){
    voice.currentTime=start
    await act(async()=>voice.dispatchEvent(new window.Event('timeupdate')))
    assert.ok(visible().src.endsWith('/bridge/'+(i+1)+'.jpg'))
  }
  await act(async()=>document.querySelector('[aria-label="Previous page"]').click())
  assert.equal(voice.currentTime,57.91)
  await act(async()=>document.querySelector('.demoReader').dispatchEvent(new window.Event('close')))
  await act(async()=>document.querySelector('.demoButton').click())
  assert.ok(visible().src.endsWith('/bridge/1.jpg'))
  assert.equal(network.mock.callCount(),0)
})
