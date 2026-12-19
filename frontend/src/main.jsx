import Story from "./Story"
import Pattern from "./Pattern"
import Recipe from "./Recipe"
import {Transcript} from './Transcript'
import React, {useState, useEffect, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {CookingPot, Spool, BookOpen, Upload, Trash2, AudioLines, LockKeyhole, ArrowRight, Library} from 'lucide-react'
import './style.css'

const kinds = [
  ['Rasoi','Recipes', CookingPot, 'Dadi’s gajar ka halwa'],
  ['Bunaai','Knitting', Spool, 'Nani’s first scarf'],
  ['Kahaani','Stories', BookOpen, 'Our winter in Shimla']
]
async function request(path='',options) {
  const res = await fetch('/api/clips'+path, options)
  if(!res.ok) {
    const data = await res.json().catch(()=>({}))
    throw Error(typeof data.detail==='string'?data.detail:'Could not complete the request. Try again.')
  }
  return res.status===204 ? null : res.json()
}
function App(){
  const [cloud,setCloud]=useState({enabled:false})
  useEffect(()=>{fetch('/api/cloud').then(r=>r.json()).then(setCloud).catch(()=>report('Cloud settings unavailable.'))},[])
  const [mode,choose]=useState('Rasoi')
  const [clips,setClips]=useState([])
  const [file,setFile]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,report]=useState('')
  const input=useRef()
  async function refresh(){setClips(await request())}
  useEffect(()=>{refresh().catch(e=>report(e.message))},[])
  async function change(event,id){
    event.preventDefault()
    if(id && !confirm('Delete this recording from your local library?')) return
    const form=event.currentTarget
    setBusy(true)
    report('')
    try{
      if(id) await request('/'+id,{method:'DELETE'})
      else {
        if(!file || !file.size || file.size>52428800) throw Error('Choose a non-empty recording up to 50 MB.')
        const body=new FormData(form)
        body.set('mode',mode)
        body.set('file',file)
        await request('',{method:'POST',body})
        form.reset()
        setFile(null)
      }
      await refresh()
    } catch(e){report(e.message)} finally {setBusy(false)}
  }
  return <>
    <header><strong><AudioLines/> Andaaz <i>Se</i></strong><small><LockKeyhole size={15}/> {cloud.enabled?'Local library · AWS enabled':'Local storage'}</small></header>
    <main>
      <section><b>THE FAMILY ARCHIVE</b>
      <h1>Keep their <i>voice.</i></h1>
      <p>Save a winter recipe, a knitting lesson or a family story in their own words.</p></section>
      <div className="columns">
        <form onSubmit={e=>change(e)}>
          <h2>New recording</h2>
          <div className="tabs">{kinds.map(([name,label,Icon])=>
            <button type="button" key={name} aria-pressed={mode===name} onClick={()=>choose(name)}>
              <Icon/>{name}<span>{label}</span>
            </button>)}</div>
          <label htmlFor="title">Recording title</label>
          <input id="title" name="title" maxLength="80" required placeholder={kinds.find(k=>k[0]===mode)[3]}/>
          <input type="file" hidden ref={input} accept=".wav,.m4a,.mp3,.mp4,.webm" onChange={e=>setFile(e.target.files[0])}/>
          <button type="button" className="drop" onClick={()=>input.current.click()}
            onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();setFile(e.dataTransfer.files[0])}}>
            <Upload/>{file?file.name:'Choose a file or drop it here'}
            <span>{file?'Click to replace':'WAV, MP3, M4A, MP4 or WebM · Up to 50 MB'}</span>
          </button>
          {error && <p role="alert">{error}</p>}
          <button className="save" disabled={busy||!file}>{busy?'Updating…':'Save recording'} <ArrowRight size={18}/></button>
        </form>
        <article><h2>Family library <small>{clips.length}</small></h2>
          {clips.length===0 && <div className="empty"><Library size={42} strokeWidth={1.3}/><h3>Your first recording goes here</h3><p>Once saved, you can replay it on this computer.</p></div>}
          {clips.map(c=><div className="clip" key={c.id}>
            <button aria-label={'Delete '+c.title} disabled={busy} onClick={e=>change(e,c.id)}><Trash2 size={18}/></button>
            <b>{c.mode}</b><h3>{c.title}</h3>
            {React.createElement(c.mime.startsWith('video')?'video':'audio',{controls:true,preload:'metadata',src:'/api/clips/'+c.id})}
            <Transcript clip={c} cloud={cloud} refresh={refresh}/>
            {c.mode==="Rasoi" && <Recipe clip={c}/>}
            {c.mode==="Bunaai" && <Pattern clip={c}/>}
            <Story clip={c}/>
          </div>)}
        </article>
      </div>
    </main>
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
