import Bedrock from './Bedrock'
import Guide from './Guide'
import {moveStep} from './guideData.js'
import React, {useState, useRef} from 'react'
import {CookingPot, Play, X} from 'lucide-react'

export default function Recipe({clip,onSaved,bedrock}) {
  const dialog=useRef()
  const player=useRef()
  const [speech,setSpeech]=useState(false)
  const [language,setLanguage]=useState('en')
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
  async function api(path,method='GET',body){
    const res=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok) {
      const detail=(await res.json().catch(()=>({}))).detail
      throw Error(typeof detail==='string'?detail:'Check the transcript length, ingredients and steps.')
    }
    return res.json()
  }
  function open(){
    dialog.current.showModal()
    setTime(null)
    setSaved(false)
    if(dirty) return
    run(async()=>{
      const data=await api('/recipe')
      setText(data.draft?.text || data.source)
      setDraft(data.draft)
      setSpeech(data.speech)
    })
  }
  function edit(next){
    if(next.steps!==draft?.steps && next.steps[focus]?.start!==draft?.steps[focus]?.start)setTime(null)
    setDraft(next)
    setDirty(true)
    setSaved(false)
  }
  function setRow(key,index,patch){
    edit({...draft,[key]:draft[key].map((item,i)=>i===index?{...item,...patch}:item)})
  }
  function jump(start){
    setTime(start)
    player.current.currentTime=start
    player.current.play().catch(()=>setError('Use the player to replay this clip.'))
  }
  function review(step){
    setFocus(draft.steps.indexOf(step))
    setMotion(null)
    jump(step.pinned??step.start)
    if(video)run(async()=>setMotion(await api('/motion?at='+step.start)))
  }
  function replay(step){
    return clip.bytes>0 && step?.start!=null && <button className="replay" disabled={busy} onClick={()=>review(step)}><Play size={13}/>{step.pinned!=null?"Pinned "+step.pinned:step.start}s</button>
  }
  return <div className="rasoi">
    <button className="cook launch" onClick={open}><CookingPot size={17}/> Open recipe</button>
    <dialog ref={dialog} onClose={()=>player.current?.pause()} aria-label="Recipe editor">
      <div className="recipeHead"><b>Rasoi · On this computer</b><button aria-label="Close recipe" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <h2>{clip.title}</h2>
      <div className="recipeGrid">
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
          <h3>1. Review the words</h3>
          {speech && <div className="tools">
            <select aria-label="Local speech language" value={language} onChange={e=>setLanguage(e.target.value)}>
              <option value="en">English</option><option value="hi">Hindi</option><option value="auto">Detect language</option>
            </select>
            <button disabled={busy} onClick={()=>{
              if(text && !confirm('Replace the transcript with local speech recognition?')) return
              run(async()=>{setText((await api('/listen?language='+language,'POST')).text);setDirty(true);setSaved(false)})
            }}>Transcribe locally</button>
          </div>}
          <span>{speech?'Whisper works with 1–60 seconds of audio. ':''}Type or paste one instruction per line.{clip.bytes>0 && ' Optional times like [00:04] link to the recording.'}</span>
          <textarea aria-label="Transcript" rows="8" maxLength={12000} disabled={busy} value={text}
            onChange={e=>{setText(e.target.value);setDirty(true);setSaved(false)}}
            placeholder={'[00:00] Grate 500 g carrots.\n[00:04] Add thoda sa ghee.\n[00:08] Stir until golden brown.'}/>
          <button className="cook" disabled={busy||!text.trim()} onClick={()=>{
            if(draft && !confirm('Rebuild from the transcript? This replaces your current recipe edits in the editor.')) return
            setTime(null);run(async()=>edit(await api('/recipe','POST',{text})))
          }}>{draft?'Rebuild from transcript':'Make recipe'}</button>
          {busy && <span role="status">Working locally…</span>}
        </div>
        <div>
          <h3>2. Check the recipe</h3>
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
            <Guide clip={clip} draft={draft} player={player} disabled={busy||draft.text!==text||draft.steps.some(s=>!s.text.trim())}/>
            {bedrock && <Bedrock route={bedrock} editor="recipe" clip={clip} player={player} draft={draft} apply={edit} disabled={busy||draft.text!==text}/>}
            {draft.text!==text && <span>Transcript changed. Rebuild to update the recipe.</span>}
            <button className="cook" disabled={busy||draft.text!==text} onClick={()=>run(async()=>{
              await api('/recipe','PUT',draft);setSaved(true);setDirty(false);onSaved()
            })}>Save recipe</button>
            {saved && <span role="status">Saved on this computer.</span>}
          </>}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
    </dialog>
  </div>
}
