import {isBridgeTitle} from './bridge'
import Progress from './Progress'
import Story from './Story'
import Recipe,{SpeechChoice} from './Recipe'
import Recorder from './Recorder'
import {Transcript} from './Transcript'
import React, {useState, useEffect, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {CookingPot, BookOpen, Upload, Trash2, AudioLines, LockKeyhole, ArrowRight, Search, Check} from 'lucide-react'
import './style.css'
import './library.css'
import './studio.css'
import {Demo,ConnectAWS,Showcase} from './Demo'

const kinds = [
  ['Rasoi','Recipe', CookingPot],
  ['Kahaani','Story', BookOpen]
]
async function request(path='',options) {
  const res = await fetch('/api/'+path, options)
  if(!res.ok) {
    const data = await res.json().catch(()=>({}))
    throw Error(typeof data.detail==='string'?data.detail:'Could not complete the request. Try again.')
  }
  return res.status===204 ? null : res.json()
}
function Budget(){
  const [left,setLeft]=useState(null)
  useEffect(()=>{
    const refresh=()=>request('budget').then(setLeft).catch(()=>setLeft(null))
    refresh()
    window.addEventListener('demo-usage',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{window.removeEventListener('demo-usage',refresh);window.removeEventListener('focus',refresh)}
  },[])
  return left&&<small role="status" className="demoBudget">
    AWS budget · ${(Math.floor(left.remaining*100)/100).toFixed(2)} available of ${left.limit} · local estimate
  </small>
}

function App(){
  const [cloud,setCloud]=useState({enabled:false})
  const [speechChoice,setSpeechChoice]=useState('hi-IN')
  const [mode,choose]=useState('Rasoi')
  const [clips,setClips]=useState([])
  const [writing,write]=useState(false)
  const [heading,setHeading]=useState('')
  const [notes,setNotes]=useState('')
  const [file,setFile]=useState(null)
  const [busy,setBusy]=useState(false)
  const [recording,setRecording]=useState(false)
  const [error,report]=useState('')
  const [query,search]=useState('')
  const [launch,setLaunch]=useState(null)
  const [preview,setPreview]=useState('')
  const input=useRef()
  const disabled=busy||recording
  const recipe=mode==='Rasoi'
  const choice=cloud.enabled?speechChoice:'en'
  const product=recipe?'recipe':'storybook'
  const english=!!cloud.bedrock && (writing || choice!=='en')
  async function refresh(){setClips((await request('clips')).filter(c=>c.mime!=='text/plain'))}
  useEffect(()=>{
    request('cloud').then(setCloud).catch(()=>report('Cloud settings unavailable.'))
    const sync=()=>refresh().catch(e=>report(e.message))
    sync()
    window.addEventListener('focus',sync)
    return ()=>window.removeEventListener('focus',sync)
  },[])
  useEffect(()=>{
    if(!file){setPreview('');return}
    const url=URL.createObjectURL(file)
    setPreview(url)
    return ()=>URL.revokeObjectURL(url)
  },[file])
  useEffect(()=>{
    if(launch){
      const el=document.getElementById(launch.id)
      const action=el?.querySelector('.launch')
      if(action?.dataset.voice==='true') action.scrollIntoView?.({block:'center'})
      action?.click()
      setLaunch(null)
    }
  },[launch,clips])
  async function change(event,id){
    event.preventDefault()
    if(id && !confirm('Delete this item and its drafts from this computer? Any S3 backup will be kept.')) return
    const form=event.currentTarget
    setBusy(true)
    report('')
    try{
      let result
      if(id) await request('clips/'+id,{method:'DELETE'})
      else{
        if(!writing && (!file || !file.size || file.size>52428800)) throw Error('Choose a non-empty recording up to 50 MB.')
        const body=new FormData(form)
        body.set('mode',mode)
        if(!body.get('title')?.trim()) body.set('title',kinds.find(k=>k[0]===mode)[1]+' · '+new Date().toLocaleString())
        if(writing) body.set('text',notes)
        else body.set('file',file)
        result=await request(writing?'notes':'clips',{method:'POST',body})
        form.reset()
        setHeading('')
        if(writing) setNotes('')
        else setFile(null)
      }
      await refresh()
      if(id)search('')
      if(result){search('');setLaunch({id:result.id,english,choice})}
    }catch(e){report(e.message)}finally{setBusy(false)}
  }
  const matches=c=>(c.title+' '+(c.recipe_title||'')+' '+c.mode).toLowerCase().includes(query.toLowerCase().trim())
  const onSaved=()=>refresh().catch(e=>report(e.message))
  return <>
    <header className="brand"><strong><AudioLines/> Andaaz <i>Se</i></strong><div className="brandActions">{cloud.enabled?<small><LockKeyhole size={15}/> AWS enabled</small>:<ConnectAWS/>}<Demo/></div></header>
    {cloud.enabled&&<Budget/>}
    <main className="studio">
      <div className="workspace">
        <form onSubmit={e=>change(e)}>
          <div className="tabs">{kinds.map(([name,label,Icon])=>
            <button type="button" key={name} disabled={disabled} aria-pressed={mode===name} onClick={()=>choose(name)}>
              <Icon size={18}/>{label}
            </button>)}</div>
          <h1>{recipe?'Make a recipe':'Tell a story'}</h1>
          <p>{cloud.bedrock?'Speak naturally. Get an English '+product+'.':'Record, upload a file or write your notes.'}</p>
          {!recipe&&<input name="title" value={heading} onChange={e=>setHeading(e.target.value)} aria-label="Title" maxLength={80} placeholder="Title (optional)"/>}
          {writing?<textarea aria-label="Your notes" required maxLength={12000} value={notes} onChange={e=>setNotes(e.target.value)} rows="6" placeholder="Type or paste your notes"/>:<>
            <input type="file" hidden ref={input} accept=".wav,.m4a,.mp3,.mp4,.webm" onChange={e=>{if(e.target.files[0])setFile(e.target.files[0]);e.target.value=''}}/>
            {preview&&!recording&&React.createElement(file?.type.startsWith('video')?'video':'audio',{src:preview,controls:true,className:'preview'})}
            {!file||recording?<Recorder onFile={setFile} onBusy={setRecording} report={report} disabled={disabled}/>:null}
            {!file&&<span>Up to 10 minutes · 50 MB</span>}
          </>}
          {!recording&&<div className="alternatives">
            {(writing||file)&&<button type="button" disabled={busy} onClick={()=>{write(false);setFile(null)}}>Record instead</button>}
            {!writing&&<button type="button" disabled={busy} onClick={()=>input.current.click()}
              onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!disabled)setFile(e.dataTransfer.files[0])}}>
              <Upload size={15}/> {file?'Replace file':'Upload file'}
            </button>}
            {!writing&&<button type="button" disabled={busy} onClick={()=>write(true)}>Type notes</button>}
          </div>}
          {file&&!writing&&!recording&&<SpeechChoice value={choice} change={setSpeechChoice} cloud={cloud} disabled={disabled}/>}
          {writing&&cloud.bedrock&&<span>Bedrock ({cloud.bedrock.label}) translates your notes and creates an English {product} in {(cloud.bedrock.region!=='ap-south-1'||(!recipe&&isBridgeTitle(heading)))?'two calls':'two text calls plus one cover call, with one possible recovery call'}. Charges may apply.</span>}
          {!recipe&&cloud.enabled&&<span>New books are saved locally and backed up to private S3.</span>}
          {busy&&<Progress label="Updating library…"/>}
          {error && <p role="alert">{error}</p>}
          {(writing||file)&&<button className="save" disabled={disabled||(writing?!notes.trim():!file)}>{busy?'Updating…':!writing?(cloud.enabled?'Transcribe audio':'Save & open'):recipe?'Make recipe':english?'Create English '+product:'Save & open'} <ArrowRight size={18}/></button>}
        </form>
        {clips.length>0 && <article>
          <h2>Library <small>{clips.length}</small></h2>
          {clips.length>4&&<div className="search"><Search size={16}/><input aria-label="Search library" placeholder="Search library" value={query} onChange={e=>search(e.target.value)}/></div>}
          {clips.length>0 && !clips.some(matches) && <p>No matching recordings.</p>}
          {clips.map(c=><div className="clip" id={c.id} hidden={!matches(c)} key={c.id}>
            <button aria-label={'Delete '+c.title} disabled={disabled} onClick={e=>change(e,c.id)}><Trash2 size={18}/></button>
            <b>{kinds.find(k=>k[0]===c.mode)?.[1]}</b><h3>{c.recipe_title||c.title}</h3>
            <div className="savedList">{[['recipe_saved','Recipe'],['book_saved','Book']].map(([field,label])=>
              c[field]?<small key={field}><Check size={14}/>{label} saved</small>:null)}
              {c.story_backup&&<small>{c.story_backup==='saved'?'S3 backup saved':'S3 backup pending'}</small>}</div>
            {c.bytes>0 && React.createElement(c.mime.startsWith('video')?'video':'audio',{controls:true,preload:'metadata',src:'/api/clips/'+c.id})}
            {c.bytes>0 && (cloud.enabled||c.state) && c.mode!=='Rasoi' && <details><summary>Transcription details</summary><Transcript clip={c} cloud={cloud} refresh={refresh}/></details>}
            {c.mode==='Rasoi' && <Recipe clip={c} cloud={cloud} initialChoice={choice} bedrock={cloud.bedrock} onSaved={onSaved}/>}
            {c.mode==='Kahaani'||c.book_saved?<Story autoCreate={c.mode==="Kahaani"&&launch?.id===c.id&&launch.english} choice={launch?.choice||choice} clip={c} bedrock={cloud.bedrock} onSaved={onSaved}/>:
              <details className="extra"><summary>More options</summary><Story autoCreate={c.mode==="Kahaani"&&launch?.id===c.id&&launch.english} choice={launch?.choice||choice} clip={c} bedrock={cloud.bedrock} onSaved={onSaved}/></details>}
          </div>)}
        </article>}
      </div>
    </main>
  </>
}
createRoot(document.getElementById('root')).render(import.meta.env.MODE==='showcase'?<Showcase/>:<App/>)
