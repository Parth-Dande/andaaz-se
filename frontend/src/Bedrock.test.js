import {test} from 'node:test'
import assert from 'node:assert/strict'
import React,{act} from 'react'
import {createRoot} from 'react-dom/client'
import {JSDOM} from 'jsdom'
import {createServer} from 'vite'

test('Bedrock preview needs confirmation and separate application',async t=>{
  const {window}=new JSDOM('<div id="app"></div>')
  globalThis.window=window
  globalThis.document=window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT=true
  const server=await createServer({server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const Component=(await server.ssrLoadModule('/src/Bedrock.jsx')).default
  const root=createRoot(document.querySelector('#app'))
  t.after(()=>act(()=>root.unmount()))
  let applied, calls=0, allowed=false
  globalThis.confirm=message=>{assert.match(message,/Tokyo/);return allowed}
  const draft={steps:[{text:'Stir'}]}
  globalThis.fetch=async(url,opts)=>{
    calls++
    assert.equal(JSON.parse(opts.body).region,'ap-northeast-1')
    assert.equal(opts.headers['X-Andaaz-Action'],'bedrock')
    assert.equal(JSON.parse(opts.body).frame,null)
    return {ok:true,json:async()=>({draft:{steps:[{text:'Stir gently'}]},checks:[],review:'Verify'})}
  }
  await act(async()=>root.render(React.createElement(Component,{
    route:{region:"ap-northeast-1",label:"Tokyo"},clip:{id:'sample',mime:'audio/wav'},editor:'recipe',draft,apply:v=>{applied=v}
  })))
  const click=label=>act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(label)).click())
  await click('Suggest')
  assert.equal(calls,0)
  allowed=true
  await click('Suggest')
  assert.equal(applied,undefined)
  await click('Discard')
  assert.equal(applied,undefined)
  await click('Suggest')
  await click('Apply')
  assert.equal(applied.steps[0].text,'Stir gently')
  assert.equal(draft.steps[0].text,'Stir')
})
