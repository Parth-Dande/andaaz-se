import {stepPicture} from './kitchenPresets'
import CookingArt from './CookingArt'
import Progress from './Progress'
import {requestDraft,requestJob,readDraftResponse} from './draftResponse.js'
import {transcribeAWS,transcriptWarning,needsTranslation} from './recipeFlow.js'
import Bedrock from './Bedrock'
import Guide from './Guide'
import {englishScript,moveStep} from './guideData.js'
import React, {useState, useRef} from 'react'
import {CookingPot, Play, X} from 'lucide-react'

export function SpeechChoice({value,change,cloud,disabled}){
  if(!cloud.enabled)return <span>Offline mode supports playback and manual transcripts only.</span>
  return <label className="speechChoice">Spoken language
    <select value={value} disabled={disabled} onChange={e=>change(e.target.value)}>
      {cloud.enabled&&<>
        <option value="hi-IN">Hindi / Hinglish · AWS</option>
        <option value="en-IN">English (India) · AWS</option>
        <option value="en-US">English (US) · AWS</option>
        <option value="auto">Other language · Detect with AWS</option>
      </>}
    </select>
    <span>Amazon Transcribe processes audio in {cloud.region}. Review the transcript before sending it to Bedrock. Charges may apply.</span>
  </label>
}

export default function Recipe({clip,onSaved,bedrock,cloud,initialChoice}) {
  const dialog=useRef()
  const player=useRef()
  const [selection,select]=useState(null)
  const choice=clip.state==='DONE' ? clip.language : selection??initialChoice
  const [progress,setProgress]=useState('')
  const [editing,setEditing]=useState(false)
  const [expanded,expand]=useState(false)
  const [text,setText]=useState('')
  const [draft,setDraft]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [dirty,setDirty]=useState(false)
  const [saved,setSaved]=useState(false)
  const [focus,setFocus]=useState(null)
  const [motion,setMotion]=useState(null)
  const [time,setTime]=useState(null)
  const base='/api/clips/'+clip.id
  const video=clip.mime.startsWith('video')
  const unknown=draft?.ingredients.filter(i=>!i.amount.trim()).length

  async function run(action){
    setBusy(true)
    setError('')
    try {await action()} catch(e){setError(e.message)} finally {setBusy(false)}
  }
  async function api(path,method='GET',body,headers={}){
    const res=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
    return readDraftResponse(res)
  }
  const pictures=bedrock?.region==='ap-south-1'
  const [changes,setChanges]=useState({})
  async function illustrate(recipe,index=null,fresh=false){
    const cover=index===null
    const i=index??0
    const step=recipe.steps[i]
    const prior=recipe.steps[i-1]
    const existing=cover?recipe.cover:step.picture
    const key=cover?'cover':i
    setProgress(cover?'Illustrating the finished dish':'Illustrating step '+(i+1)+' of '+recipe.steps.length)
    try{
      const body={
        title:recipe.title||'',step:i+1,sceneText:cover?'Finished dish':step.text,cue:cover?'':step.cue||'',
        ingredients:recipe.ingredients.filter(item=>cover||item.step<=i).map(item=>[item.amount,item.name].join(' ').trim()),
        previousStep:prior?.text||'',previousPicture:existing?.description||prior?.picture?.description||'',
        environment:existing?.environment||recipe.cover?.environment||'',
        changes:fresh?'':changes[key]||'',redraw:!fresh
      }
      if(cover)body.method=recipe.steps.map(s=>({instruction:s.text,cue:s.cue||''}))
      const {picture}=await requestJob(base,'illustrations',bedrock.region,body,setProgress)
      if(!picture)throw Error('Missing illustration.')
      const next=cover?{...recipe,cover:picture}:{...recipe,steps:recipe.steps.map((s,j)=>j===i?{...s,picture}:s)}
      edit(next)
      setChanges({})
      return next
    }catch(e){
      setError('Illustration unavailable. '+e.message+' You can still save this recipe.')
      return recipe
    }finally{setProgress('')}
  }
  async function createRecipe(source,aws){
    const result=await convert(source,aws)
    edit(result)
    setChanges({})
    setEditing(false)
    expand(false)
    if(!dialog.current.open)dialog.current.showModal()
    if(dialog.current)dialog.current.scrollTop=0
    if(aws&&pictures&&!needsTranslation(result)){
      const final=await illustrate(result,null,true)
      if(!draft&&!clip.recipe_saved){
        try{
          await api('/recipe','PUT',final)
          setSaved(true)
          setDirty(false)
          onSaved()
        }catch{setError('Auto-save failed. Choose Save recipe to try again.')}
      }
    }
  }
  async function convert(source,useAI){
    if(useAI && bedrock){
      setProgress('Translating your words')
      try{return await requestDraft(base,'recipe',bedrock.region,source,setProgress)}finally{setProgress('')}
    }
    if(/[^\p{Script=Latin}\P{Letter}]/u.test(source)||/\b(karo|phir|thoda|dalo|karein)\b/i.test(source))
      throw Error('English translation needs Bedrock. Use AWS mode or enter English instructions.')
    return api('/recipe','POST',{text:source})
  }
  const untranslated=draft && needsTranslation(draft)
  const pending=['PENDING','CLEANUP'].includes(clip.state)
  const quick=!clip.recipe_saved && !dirty
  function make(){
    if(!quick || (clip.bytes && !cloud.enabled)) return open()
    setEditing(false)
    run(async()=>{
      let source=''
      const aws=clip.bytes===0?!!bedrock:cloud.enabled
      try {
        if(aws && clip.bytes>0 && clip.state!=='DONE'){
          setProgress('Transcribing with AWS…')
          await transcribeAWS(clip.id,choice,!pending)
        }
        const data=await api('/recipe')
        if(data.draft){
          setText(data.draft.text)
          setDraft(data.draft)
          dialog.current.showModal()
          return
        }
        source=data.source
        setText(source)
        if(clip.bytes){
          expand(true)
          dialog.current.showModal()
          return
        }
        if(!source.trim()) throw Error('No speech detected. Retry or enter the words manually.')
        const warning=transcriptWarning(source,false)
        if(warning) throw Error(warning)
        setProgress('Translating and writing your recipe…')
        await createRecipe(source,aws)
      }catch(e){
        if(source){
          expand(true)
          setDirty(true)
          dialog.current.showModal()
        }
        throw e
      }finally{
        setProgress('')
        if(aws) onSaved()
      }
    })
  }
  function open(){
    dialog.current.showModal()
    setTime(null)
    setSaved(false)
    setEditing(false)
    if(dirty){setEditing(!!untranslated);return}
    expand(true)
    run(async()=>{
      const data=await api('/recipe')
      setEditing(!!data.draft && needsTranslation(data.draft))
      expand(!data.draft || needsTranslation(data.draft))
      setText(data.draft?.text || data.source)
      setDraft(data.draft)
    })
  }
  function edit(next){
    if(next.steps!==draft?.steps)setChanges({})
    if(next.steps!==draft?.steps && next.steps[focus]?.start!==draft?.steps[focus]?.start)setTime(null)
    setDraft(next)
    setDirty(true)
    setSaved(false)
  }
  function setRow(key,index,patch){
    if(key==='steps' && ('text' in patch||'cue' in patch)) patch={...patch,picture:null}
    edit({...draft,[key]:draft[key].map((item,i)=>i===index?{...item,...patch}:item)})
  }
  function jump(start){
    setTime(start)
    player.current.currentTime=start
    player.current.play().catch(()=>setError('Use the player to replay this clip.'))
  }
  function review(step){
    if(video)setEditing(true)
    setFocus(draft.steps.indexOf(step))
    setMotion(null)
    jump(step.pinned??step.start)
    if(video)run(async()=>setMotion(await api('/motion?at='+step.start)))
  }
  function replay(step){
    return clip.bytes>0 && step?.start!=null && <button className="replay" disabled={busy} onClick={()=>review(step)}><Play size={13}/>{step.pinned!=null?"Pinned "+step.pinned:step.start}s</button>
  }
  return <div className="rasoi">
    {quick && !clip.bytes && bedrock && <span>Make recipe sends the transcript to Bedrock ({bedrock.label}) to translate, then write the recipe. Two text calls{pictures?' plus one cover call, with one possible recovery call':''}. Charges may apply.</span>}
    {quick && clip.bytes>0 && !pending && clip.state!=='DONE' && <SpeechChoice value={choice} change={select} cloud={cloud} disabled={busy}/>}
    <button className="cook launch" data-voice={quick} disabled={busy} onClick={make}><CookingPot size={17}/> {progress||(quick?(!clip.bytes?'Make recipe':!cloud.enabled?'Enter transcript':pending?'Check status':clip.state==='DONE'?'Review transcript':'Transcribe audio'):'Open recipe')}</button>
    {progress&&!dialog.current?.open&&<Progress label={progress} story={pictures}/> }
    {quick && !pending && <button className="manual" disabled={busy} onClick={open}>Edit source words</button>}
    {error && !dialog.current?.open && <p role="alert">{error}</p>}
    <dialog className="recipeResult" ref={dialog} onClose={()=>player.current?.pause()} aria-label="Recipe editor">
      <div className="recipeHead"><b>English recipe</b><button aria-label="Close recipe" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <h2>{draft?.title||'Recipe'}</h2>
      {untranslated&&<p role="alert">Use English for all fields or rebuild from the source words with Bedrock.</p>}
      {busy&&<Progress label={progress||'Working…'} story={pictures}/>}
      {draft&&<div className="resultTabs">
        <button disabled={busy||untranslated} aria-pressed={!editing} onClick={()=>setEditing(false)}>Recipe</button>
        <button disabled={busy} aria-pressed={editing} onClick={()=>setEditing(true)}>Edit</button>
      </div>}
      {draft&&!editing&&!untranslated&&<section className="finished" lang="en">
        <CookingArt picture={draft.cover}/>
        {pictures&&!busy&&<div className="pictureEdit">
          <input aria-label="Finished dish picture changes" maxLength={200} placeholder="Describe a change (optional)" value={changes.cover||''} onChange={e=>setChanges({...changes,cover:e.target.value})}/>
          <button disabled={draft.steps.some(s=>!s.text.trim())} onClick={()=>run(()=>illustrate(draft))}>{draft.cover?'Regenerate cover':'Illustrate finished dish'} · 1–2 AWS calls</button>
        </div>}
        <h3>Ingredients</h3>
        <ul>{draft.ingredients.map((item,i)=><li key={i}><strong>{item.name}</strong><span>{item.amount||'Check amount'}</span></li>)}</ul>
        {!draft.ingredients.length&&<p>Check the steps and add any missing ingredients in Edit.</p>}
        <h3>Method</h3>
        <ol>{draft.steps.map((step,i)=><li key={i}>{step.text} {replay(step)}
          {step.cue&&!step.text.includes(step.cue)&&<span>{step.cue}</span>}
          <CookingArt picture={stepPicture(step)}/>
          {pictures&&!busy&&<div className="pictureEdit">
            <input aria-label={'Picture changes for step '+(i+1)} maxLength={200} placeholder="Describe a change (optional)" value={changes[i]||''} onChange={e=>setChanges({...changes,[i]:e.target.value})}/>
            <button disabled={!step.text.trim()} onClick={()=>run(()=>illustrate(draft,i))}>{step.picture?'Regenerate illustration':'Illustrate step'} · 1–2 AWS calls</button>
          </div>}
          </li>)}</ol>
        <details><summary>English script</summary><p>{englishScript(draft.steps,draft.ingredients)}</p></details>
      </section>}
      <div className="recipeGrid" hidden={!!draft&&!editing&&!untranslated}>
        <div>
          {clip.bytes===0?<span className="exampleTag">{clip.mime==='text/plain'?'Text example':'Written notes'} · No recording</span>:React.createElement(video?'video':'audio',{ref:player,controls:true,preload:'metadata',src:base})}
          {video && time!=null && <div key={time}>
            {motion && <div className="tools">{motion.moment==null?<span>No clear movement nearby.</span>:
              <button onClick={()=>jump(motion.moment)}>Largest change · {motion.moment.toFixed(2)}s</button>}</div>}
            {draft?.steps[focus] && <div className="tools">
              <button onClick={()=>{
                player.current.pause()
                const pinned=Number(player.current.currentTime.toFixed(2))
                setRow('steps',focus,{pinned});setTime(pinned)
              }}>Pin current frame to step {focus+1}</button>
              {draft.steps[focus].pinned!=null && <button onClick={()=>{
                setRow('steps',focus,{pinned:null});jump(draft.steps[focus].start)
              }}>Restore speech time</button>}
            </div>}
            <span>Nearby frames · Choose one to replay</span>
            <div className="frames">{[...new Set([Math.max(0,time-1),time,time+1])].map(t=>
              <button key={t} onClick={()=>jump(t)}>
                <img src={base+'/frame?at='+t} alt="No frame" onError={e=>e.target.hidden=true}/>{t.toFixed(1)}s
              </button>)}</div>
          </div>}
          <details className="sourceWords" open={expanded} onToggle={e=>expand(e.currentTarget.open)}>
          <summary>Review transcript</summary>
          <span>Type or paste one instruction per line.{clip.bytes>0 && ' Optional times like [00:04] link to the recording.'}</span>
          <textarea aria-label="Transcript" rows="8" maxLength={12000} disabled={busy} value={text}
            onChange={e=>{setError('');setText(e.target.value);setDirty(true);setSaved(false)}}
            placeholder="Enter or correct the transcript"/>
          {transcriptWarning(text,false) && <p role="alert">{transcriptWarning(text,false)}</p>}
          {bedrock&&<span>Making or rebuilding sends these words to Bedrock ({bedrock.label}) to translate, then write the recipe. Two text calls{pictures?' plus one cover call, with one possible recovery call':''}. Charges may apply.</span>}
          <button className="cook" disabled={busy||!text.trim()||!!transcriptWarning(text,false)} onClick={()=>{
            if(draft && !confirm('Rebuild from the transcript? This replaces your current recipe edits in the editor.')) return
            setTime(null);run(()=>createRecipe(text,true))
          }}>{draft?'Rebuild from transcript':'Make recipe'}</button>
          </details>

        </div>
        <div>
          <h3>Check the recipe</h3>
          {!draft?<p>Make a draft to review ingredients, missing amounts and cooking cues.</p>:<>
            <b>Ingredients</b>
            <span>{unknown?unknown+(unknown===1?' amount':' amounts')+' to check. '+(clip.bytes?'Replay the source before filling them in.':'Leave unknown quantities blank.'):'Review all measurements before cooking.'}</span>
            {draft.steps.map((s,i)=>s.review_ingredient && !draft.ingredients.some(item=>item.step===i) &&
              <div className="exampleTag" key={i}>
                Check step {i+1}. No ingredient recognized in “{s.text}” {replay(s)}
                <button onClick={()=>edit({...draft,ingredients:[...draft.ingredients,{name:'',amount:'',step:i}]})}>Add missing ingredient</button>
                <button onClick={()=>setRow('steps',i,{review_ingredient:false})}>Dismiss</button>
              </div>)}
            {draft.ingredients.map((item,i)=><div key={i} className="ingredient">
              <input aria-label={'Ingredient '+(i+1)} placeholder="Ingredient" value={item.name} onChange={e=>setRow('ingredients',i,{name:e.target.value})}/>
              <input aria-label={'Amount for '+item.name} placeholder="How much?" value={item.amount} onChange={e=>setRow('ingredients',i,{amount:e.target.value})}/>
              <select aria-label={'Linked step for '+item.name} value={item.step} onChange={e=>setRow('ingredients',i,{step:Number(e.target.value)})}>
                {draft.steps.map((_,j)=><option value={j} key={j}>{j+1}</option>)}
              </select>
              {replay(draft.steps[item.step])}
              <button aria-label={'Remove '+item.name} onClick={()=>edit({...draft,ingredients:draft.ingredients.filter((_,j)=>j!==i)})}>×</button>
            </div>)}
            <button onClick={()=>edit({...draft,ingredients:[...draft.ingredients,{name:'',amount:'',step:0}]})}>+ Ingredient</button>
            <h3>Cooking steps</h3>
            {draft.steps.map((s,i)=><div className="step" key={i}>
              <b>Step {i+1}</b> {replay(s)}
              <div className="tools">
                <button disabled={!i} onClick={()=>{setTime(null);edit(moveStep(draft,i,i-1))}}>Move up</button>
                <button disabled={i===draft.steps.length-1} onClick={()=>{setTime(null);edit(moveStep(draft,i,i+1))}}>Move down</button>
                <button disabled={draft.steps.length===1||draft.ingredients.some(item=>item.step===i)}
                  title="Remove or reassign linked ingredients first" onClick={()=>edit({...draft,
                  steps:draft.steps.filter((_,j)=>i!==j),ingredients:draft.ingredients.map(item=>item.step>i?{...item,step:item.step-1}:item)})}>Remove</button>
              </div>
              <textarea rows="2" aria-label={'Step '+(i+1)} value={s.text} onChange={e=>setRow('steps',i,{text:e.target.value})}/>
              <input aria-label={'Cue '+(i+1)} placeholder="Add a cue, e.g. golden brown" value={s.cue} onChange={e=>setRow('steps',i,{cue:e.target.value})}/>
            </div>)}
            <button disabled={draft.steps.length>=200} onClick={()=>edit({...draft,steps:[...draft.steps,{text:'',cue:'',start:null}]})}>+ Cooking step</button>
            {bedrock && <Bedrock route={bedrock} editor="recipe" clip={clip} player={player} draft={draft} apply={next=>edit({...next,steps:next.steps.map((s,i)=>s.text===draft.steps[i].text?s:{...s,picture:null})})} disabled={busy||untranslated||draft.text!==text}/>}
          </>}
        </div>
      </div>
      {draft&&<>
            {draft.text!==text && <span>Transcript changed. Rebuild to update the recipe.</span>}
            <button className="cook" disabled={busy||untranslated||draft.text!==text} onClick={()=>run(async()=>{
              await api('/recipe','PUT',draft);setSaved(true);setDirty(false);onSaved()
            })}>Save recipe</button>
            {saved && <span role="status">Recipe saved.</span>}
            <Guide clip={{...clip,title:draft.title||'Recipe'}} draft={draft} player={player} disabled={busy||untranslated||draft.text!==text||draft.steps.some(s=>!s.text.trim())}/>
      </>}
      {error && <p role="alert">{error}</p>}
    </dialog>
  </div>
}
