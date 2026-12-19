import {test} from 'node:test'
import assert from 'node:assert/strict'
import React,{act} from 'react'
import {createRoot} from 'react-dom/client'
import {JSDOM} from 'jsdom'
import {createServer} from 'vite'

test('microphone starts on request, stops its track and returns a preview file',async t=>{
  const {window}=new JSDOM('<div id="app"></div>')
  globalThis.window=window
  globalThis.document=window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT=true
  let stopped=false, busy=false, file, message
  class Recorder{
    static isTypeSupported(type){return type.startsWith('audio/webm')}
    start(){this.state='recording'}
    stop(){
      this.ondataavailable({data:new Blob(['sample'])})
      this.onstop()
    }
  }
  globalThis.MediaRecorder=window.MediaRecorder=Recorder
  const track={stop:()=>{stopped=true}}
  const devices={getUserMedia:async()=>({getTracks:()=>[track]})}
  Object.defineProperty(globalThis.navigator,'mediaDevices',{value:devices,configurable:true})
  const server=await createServer({server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const Component=(await server.ssrLoadModule('/src/Recorder.jsx')).default
  const root=createRoot(document.querySelector('#app'))
  t.after(()=>act(()=>root.unmount()))
  await act(async()=>root.render(React.createElement(Component,{
    onBusy:value=>{busy=value},report:value=>{message=value},onFile:value=>{file=value}
  })))
  const click=()=>act(async()=>document.querySelector('button').click())
  assert.equal(busy,false)
  await click()
  assert.equal(busy,true)
  await click()
  assert.equal(stopped,true)
  assert.equal(busy,false)
  assert.equal(file.size,6)
  assert.match(file.type,/audio\/webm/)
  devices.getUserMedia=async()=>{throw Error('permission denied')}
  await click()
  assert.equal(busy,false)
  assert.match(message,/Microphone unavailable/)
})
