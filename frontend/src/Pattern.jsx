import {EnglishDraft,useEnglishDraft} from './EnglishDraft'
import Bedrock from './Bedrock'
import Guide from './Guide'
import React, {useEffect, useRef, useState} from 'react'
import {Spool, X, Play} from 'lucide-react'

const number = value => value === '' ? null : Number(value)

export default function Pattern({clip,onSaved,bedrock,autoCreate,choice}){
  const dialog=useRef()
  const player=useRef()
  const [text,setText]=useState('')
  const [pattern,setPattern]=useState(null)
  const [speech,setSpeech]=useState(false)
  const [language,setLanguage]=useState('en')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [status,setStatus]=useState('')
  const [checks,setChecks]=useState([])
  const [warning,setWarning]=useState('')
  const url='/api/clips/'+clip.id+'/pattern'

  async function api(path='',method='GET',body){
    const res=await fetch(url+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await res.json()
    if(!res.ok) throw Error(typeof data.detail==='string'?data.detail:'Check the row labels, instructions and counts (1–10,000).')
    return data
  }

  useEffect(()=>{
    if(!pattern) return
    let current=true
    setChecks([])
    setWarning('')
    const timer=setTimeout(async()=>{
      try{
        const results=await api('/check','POST',pattern)
        if(current) setChecks(results)
      } catch(e){if(current) setWarning(e.message)}
    },250)
    return ()=>{current=false; clearTimeout(timer)}
  },[pattern])

  async function run(action){
    setBusy(true)
    setError('')
    try{await action()}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const flow=useEnglishDraft({clip,editor:'pattern',bedrock,choice,api,onSaved,setText,
    apply(result){setPattern(result);setStatus('Unsaved changes')}})
  function open(){
    dialog.current.showModal()
    if(status==='Unsaved changes') return
    run(async()=>{
      const data=await api()
      setSpeech(data.speech)
      setText(data.draft?.text || data.source)
      setPattern(data.draft)
      setStatus('')
      if(autoCreate && !data.draft) await flow.generate(data.source)
    })
  }
  function changeText(value){
    setText(value)
    setStatus('Unsaved changes')
  }
  function edit(patch){
    setPattern({...pattern,...patch})
    setStatus('Unsaved changes')
  }
  function changeRow(index,patch){
    edit({rows:pattern.rows.map((r,i)=>i===index?{...r,...patch}:r)})
  }
  function field(key,label,numeric=false){
    return <label>{label}<input type={numeric?'number':'text'} min={key==='edges'?0:1}
      value={pattern[key]??''} onChange={e=>edit({[key]:numeric?number(e.target.value):e.target.value})}/></label>
  }
  return <div className="rasoi bunaai">
    <button className="cook launch" disabled={busy} onClick={open}><Spool size={18}/> Open knitting pattern</button>
    <dialog ref={dialog} aria-label="Knitting pattern" onClose={()=>player.current?.pause()}>
      <div className="recipeHead"><b>Knitting pattern</b><span role="status">{busy?(flow.progress||'Working…'):status}</span>
        <button aria-label="Close pattern" onClick={()=>dialog.current.close()}><X size={18}/></button>
      </div>
      <h2>{clip.title}</h2>
      <div className="recipeGrid">
        <div>
          {clip.bytes===0?<span className="exampleTag">{clip.mime==='text/plain'?'Text example':'Written notes'} · No recording</span>:React.createElement(clip.mime.startsWith('video')?'video':'audio',{ref:player,controls:true,preload:'none',src:'/api/clips/'+clip.id})}
          <h3>1. Review the lesson</h3>
          <details className="sourceWords" open={!pattern || !!error}>
          <summary>Review or correct source words</summary>
          {speech && <div className="tools">
            <select aria-label="Knitting lesson language" disabled={busy} value={language} onChange={e=>setLanguage(e.target.value)}>
              <option value="en">English</option><option value="hi">Hindi</option><option value="auto">Detect language</option>
            </select>
            <button disabled={busy} onClick={()=>{
              if(text && !confirm('Replace your text with a local transcript?')) return
              run(async()=>changeText((await api('/listen?language='+language,'POST')).text))
            }}>Transcribe locally</button>
          </div>}
          <span>{speech?'Use 1 second to 10 minutes of audio or enter the lesson below. ':''}Use a separate line for each row.{clip.bytes>0 && ' Add [mm:ss] to link a row to the recording.'}</span>
          <textarea aria-label="Knitting transcript" placeholder="Type or paste the source words" rows="9" disabled={busy} maxLength={12000} value={text} onChange={e=>changeText(e.target.value)}/>
          {!text && <button onClick={()=>changeText(example)} disabled={busy}>Try a sample scarf lesson</button>}
          <EnglishDraft flow={flow} clip={clip} bedrock={bedrock} text={text} run={run} busy={busy}
            existing={pattern} label="pattern"/>
          <button className="cook" disabled={!text.trim()||busy} onClick={()=>{
            if(pattern && !confirm('Rebuild the draft? This replaces your current pattern edits.')) return
            run(async()=>{setPattern(await api('','POST',{text}));setStatus('Unsaved changes')})
          }}>{bedrock?'Build locally':pattern?'Rebuild pattern':'Create pattern'}</button>
          </details>
          <details><summary>Stitch notation</summary>
            <span>K2 means knit two, P2 means purl two. K2tog and SSK each turn two stitches into one. KFB turns one into two. YO adds one. Enter one complete repeat per row, excluding the edges. Enter 1 for a single pass.</span>
          </details>
        </div>
        <div>
          <h3>2. Check the pattern</h3>
          {!pattern?<p>Create a draft to review materials, row instructions and stitch counts.</p>:
          <fieldset disabled={busy}>
            {field('yarn','Yarn')}{field('needles','Needles')}{field('gauge','Gauge')}
            <div className="pair">{field('cast_on','Cast-on stitches',true)}{field('edges','Total edge stitches',true)}</div>
            <span>Include both edges in the cast-on. Enter 0 for no edges. Edge stitches stay unchanged on each row.</span>
            <h3>Rows</h3>
            {!pattern.rows.length && <span>No rows recognized. Add one below.</span>}
            {pattern.rows.map((row,i)=><div className="step" key={i}>
              <div className="tools">
                <input aria-label={'Row label '+(i+1)} value={row.label} onChange={e=>changeRow(i,{label:e.target.value})}/>
                {clip.bytes>0 && row.start!=null && <button className="replay" onClick={()=>{
                  player.current.currentTime=row.start
                  player.current.play().catch(()=>setError('Use the player to replay the source.'))
                }}><Play size={12}/> {row.start}s</button>}
                <button aria-label={'Remove row '+(i+1)} onClick={()=>edit({rows:pattern.rows.filter((_,j)=>j!==i)})}>×</button>
              </div>
              <div className="pair">
                <label>Stitches per repeat<input placeholder="K2 P2" value={row.stitches} onChange={e=>changeRow(i,{stitches:e.target.value})}/></label>
                <label>Repeats<input type="number" min="1" value={row.repeats??''} onChange={e=>changeRow(i,{repeats:number(e.target.value)})}/></label>
              </div>
              {checks[i] && <span role="status" className={checks[i].end===null?'review':'fits'}>
                {checks[i].end===null?'Review · ':'Fits · '}{checks[i].message}
              </span>}
            </div>)}
            <button disabled={pattern.rows.length>=100} onClick={()=>edit({rows:[...pattern.rows,{label:'Row '+(pattern.rows.length+1),stitches:'',start:null,repeats:null}]})}>+ Add row</button>
            <div className="finish">{field('finish','Finishing instructions')}</div>
            <Guide clip={clip} draft={pattern} checks={checks} player={player} disabled={pattern.text!==text||checks.length!==pattern.rows.length}/>
            {warning && <span role="alert">{warning}</span>}
            {bedrock && <Bedrock route={bedrock} editor="pattern" clip={clip} player={player} draft={pattern} apply={edit} disabled={busy||pattern.text!==text}/>}
            {pattern.text!==text && <span>Rebuild to use your edited transcript.</span>}
            <button className="cook" disabled={pattern.text!==text} onClick={()=>run(async()=>{
              setChecks(await api('','PUT',pattern))
              setStatus('Draft saved locally');onSaved()
            })}>Save pattern draft</button>
          </fieldset>}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
    </dialog>
  </div>
}
