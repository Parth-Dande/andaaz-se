import Story from './Story'
import Pattern from './Pattern'
import Recipe,{SpeechChoice} from './Recipe'
import Recorder from './Recorder'
import Illustration from './Illustration'
import {Transcript} from './Transcript'
import React, {useState, useEffect, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {CookingPot, Spool, BookOpen, Upload, Trash2, AudioLines, LockKeyhole, ArrowRight, Search, Check} from 'lucide-react'
import './style.css'
import './library.css'

const kinds = [
  ['Rasoi','Recipes', CookingPot, 'Dadi’s gajar ka halwa','tea','Winter halwa'],
  ['Bunaai','Knitting', Spool, 'Nani’s first scarf','yarn','Red scarf'],
  ['Kahaani','Stories', BookOpen, 'Our winter in Shimla','stars','First snow']
]
async function request(path='',options) {
  const res = await fetch('/api/'+path, options)
  if(!res.ok) {
    const data = await res.json().catch(()=>({}))
    throw Error(typeof data.detail==='string'?data.detail:'Could not complete the request. Try again.')
  }
  return res.status===204 ? null : res.json()
}
function App(){
  const [cloud,setCloud]=useState({enabled:false})
  const [speechChoice,setSpeechChoice]=useState('hi-IN')
  const [mode,choose]=useState('Rasoi')
  const [clips,setClips]=useState([])
  const [writing,write]=useState(false)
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
  const voiceRecipe=mode==='Rasoi'&&!writing
  const choice=cloud.enabled?speechChoice:'en'
  async function refresh(){setClips(await request('clips'))}
  useEffect(()=>{
    request('cloud').then(setCloud).catch(()=>report('Cloud settings unavailable.'))
    refresh().catch(e=>report(e.message))
  },[])
  useEffect(()=>{
    if(!file){setPreview('');return}
    const url=URL.createObjectURL(file)
    setPreview(url)
    return ()=>URL.revokeObjectURL(url)
  },[file])
  useEffect(()=>{
    if(launch){
      const el=document.getElementById(launch)
      const action=el?.querySelector('.launch')
      if(action?.dataset.voice==='true') action.scrollIntoView?.({block:'center'})
      action?.click()
      setLaunch(null)
    }
  },[launch,clips])
  async function change(event,id,sample){
    event.preventDefault()
    if(id && !confirm('Delete this item and all its saved drafts from this computer?')) return
    const form=event.currentTarget
    setBusy(true)
    report('')
    try{
      let result
      if(id) await request('clips/'+id,{method:'DELETE'})
      else if(sample) result=await request('samples/'+sample,{method:'POST'})
      else{
        if(!writing && (!file || !file.size || file.size>52428800)) throw Error('Choose a non-empty recording up to 50 MB.')
        const body=new FormData(form)
        body.set('mode',mode)
        if(voiceRecipe && !body.get('title').trim()) body.set('title','Recipe · '+new Date().toLocaleString())
        if(writing) body.set('text',notes)
        else body.set('file',file)
        result=await request(writing?'notes':'clips',{method:'POST',body})
        form.reset()
        if(writing) setNotes('')
        else setFile(null)
      }
      await refresh()
      if(result){search('');setLaunch(result.id)}
    }catch(e){report(e.message)}finally{setBusy(false)}
  }
  const matches=c=>(c.title+' '+c.mode).toLowerCase().includes(query.toLowerCase().trim())
  const onSaved=()=>refresh().catch(e=>report(e.message))
  return <>
    <header><strong><AudioLines/> Andaaz <i>Se</i></strong><small><LockKeyhole size={15}/> {cloud.enabled?'Local library · AWS enabled':'On this computer'}</small></header>
    <main>
      <section className="winter">
        <div><b>THE FAMILY ARCHIVE</b>
          <h1>Keep their <i>voice.</i></h1>
          <p>Turn a family recording into a recipe, a knitting pattern or an illustrated storybook.</p>
        </div>
        <Illustration scene="snow"/>
      </section>
      <div className="columns">
        <form onSubmit={e=>change(e)}>
          <h2>New memory</h2>
          <div className="tabs">{kinds.map(([name,label,Icon])=>
            <button type="button" key={name} disabled={disabled} aria-pressed={mode===name} onClick={()=>choose(name)}>
              <Icon/>{name}<span>{label}</span>
            </button>)}</div>
          <div className="sourceSwitch">
            <button type="button" aria-pressed={!writing} disabled={disabled} onClick={()=>write(false)}>Audio or video</button>
            <button type="button" aria-pressed={writing} disabled={disabled} onClick={()=>write(true)}>Written notes</button>
          </div>
          <label htmlFor="title">Title{voiceRecipe?' (optional)':''}</label>
          <input id="title" name="title" maxLength="80" required={!voiceRecipe} placeholder={kinds.find(k=>k[0]===mode)[3]}/>
          {writing?<label>Your notes<textarea required maxLength={12000} value={notes} onChange={e=>setNotes(e.target.value)} rows="7" placeholder="Write or paste your memory here…"/></label>:<>
          <input type="file" hidden ref={input} accept=".wav,.m4a,.mp3,.mp4,.webm" onChange={e=>{if(e.target.files[0])setFile(e.target.files[0]);e.target.value=''}}/>
          <button type="button" className="drop" disabled={disabled} onClick={()=>input.current.click()}
            onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!disabled)setFile(e.dataTransfer.files[0])}}>
            <Upload/>{file?file.name:'Choose a file or drop it here'}
            <span>{file?'Choose another file':'WAV, MP3, M4A, MP4 or WebM · Up to 50 MB'}</span>
          </button>
          {preview && React.createElement(file?.type.startsWith('video')?'video':'audio',{src:preview,controls:true,className:'preview'})}
          <Recorder onFile={setFile} onBusy={setRecording} report={report} disabled={disabled}/>
          <span>Record with permission. Up to 10 minutes and 50 MB.</span></>}
          {voiceRecipe&&file&&<SpeechChoice value={choice} change={setSpeechChoice} cloud={cloud} disabled={disabled}/>}
          {error && <p role="alert">{error}</p>}
          <button className="save" disabled={disabled||(writing?!notes.trim():!file)}>{busy?'Updating…':voiceRecipe?'Make recipe':'Save & open'} <ArrowRight size={18}/></button>
        </form>
        <article>
          <h2>Family library <small>{clips.length}</small></h2>
          <div className="examples">
            <label>Try a text example</label>
            <div>{kinds.map(([name,,, ,scene,title])=>
              <button key={name} disabled={disabled} onClick={e=>change(e,null,name)}>
                <Illustration scene={scene}/>{title}<span>{name}</span>
              </button>)}</div>
          </div>
          <details className="film"><summary>Watch the offline preview · 55 seconds</summary>
            <video controls muted preload="none" src="/preview.mp4" aria-label="Illustrated walkthrough of the sample results"/>
          </details>
          {clips.length===0?<div className="first"><BookOpen/><h3>Start with a family memory</h3><span>Save a recording or try an example above. Your work will appear here.</span></div>:
          <div className="search"><Search size={16}/><input aria-label="Search library" placeholder="Search by title or collection" value={query} onChange={e=>search(e.target.value)}/></div>}
          {clips.length>0 && !clips.some(matches) && <p>No matching recordings or examples.</p>}
          {clips.map(c=><div className="clip" id={c.id} hidden={!matches(c)} key={c.id}>
            <button aria-label={'Delete '+c.title} disabled={disabled} onClick={e=>change(e,c.id)}><Trash2 size={18}/></button>
            <b>{c.mode}{c.mime==='text/plain'?' · Example':c.bytes===0?' · Notes':''}</b><h3>{c.title}</h3>
            <div className="savedList">{[['recipe_saved','Recipe'],['pattern_saved','Pattern'],['book_saved','Book']].map(([field,label])=>
              c[field]?<small key={field}><Check size={14}/>{label} saved</small>:null)}</div>
            {c.bytes>0 && React.createElement(c.mime.startsWith('video')?'video':'audio',{controls:true,preload:'metadata',src:'/api/clips/'+c.id})}
            {c.bytes>0 && (cloud.enabled||c.state) && (c.mode!=='Rasoi'||c.recipe_saved||c.state==='DONE') &&
              (c.mode==='Rasoi' && c.result
                ? <details className="sourceWords"><summary>Original transcript</summary><Transcript clip={c} cloud={cloud} refresh={refresh}/></details>
                : <Transcript clip={c} cloud={cloud} refresh={refresh}/>)}
            {c.mode==='Rasoi' && <Recipe clip={c} cloud={cloud} initialChoice={choice} bedrock={cloud.bedrock} onSaved={onSaved}/>}
            {c.mode==='Bunaai' && <Pattern clip={c} bedrock={cloud.bedrock} onSaved={onSaved}/>}
            <Story clip={c} bedrock={cloud.bedrock} onSaved={onSaved}/>
          </div>)}
        </article>
      </div>
    </main>
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
