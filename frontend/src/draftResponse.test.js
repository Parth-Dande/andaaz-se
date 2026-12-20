import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readDraftResponse,requestDraft} from './draftResponse.js'

test('empty and invalid responses give a readable error and preserve API details',async()=>{
  for(const content of ['', '{"title":', '<html>']){
    await assert.rejects(readDraftResponse(new Response(content)),/incomplete response/)
  }
  await assert.rejects(readDraftResponse(Response.json({detail:'Quota reached'},{status:429})),/Quota reached/)
})

test('recover an interrupted story response without repeating the paid request',async t=>{
  const phases=[]
  let posts=0,reads=0
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(options?.method==='POST'){posts++;return new Response(null,{status:202})}
    assert.match(url,/generation\//)
    if(++reads===1)return Response.json({phase:'Writing your storybook'},{status:202})
    return reads===2?new Response(''):Response.json({title:'Winter'})
  })
  const result=await requestDraft('/api/clips/test','story','ap-south-1','A snowy morning.',phase=>phases.push(phase))
  assert.equal(result.title,'Winter')
  assert.equal(posts,1)
  assert.equal(reads,3)
  assert.deepEqual(phases,['Writing your storybook','Reconnecting to the existing job…'])
})
