import React,{useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {guideData,guideHTML} from './guideData.js'
import {downloadHTML} from './bookExport'
import './guide.css'

export default function Guide({clip,draft,checks,disabled,player}){
  const guide=guideData(draft,checks)
  const modal=useRef()
  const [index,select]=useState(0)
  const step=guide.instructions[index]
  const [issue,setIssue]=useState('')
  const [printing,print]=useState(false)
  const [reading,setReading]=useState(false)
  function stop(){
    if(reading)window.speechSynthesis?.cancel()
    setReading(false)
    player.current?.pause()
  }
  function navigate(i){stop();setIssue('');select(i)}
  function speak(){
    stop()
    const synth=window.speechSynthesis
    const lang=/[\u0900-\u097f]/.test(step.body)?'hi':'en'
    const voice=synth?.getVoices().find(v=>v.localService&&v.lang.startsWith(lang))
    if(!voice)return setIssue('No matching offline system voice. Try replaying your source.')
    const line=new SpeechSynthesisUtterance([step.label,step.body,step.note].filter(Boolean).join('. '))
    line.voice=voice
    line.lang=voice.lang
    line.onend=line.onerror=()=>setReading(false)
    setIssue('');setReading(true);synth.speak(line)
  }
  return <div className="guide">
    <div className="tools">
      <button disabled={disabled||!guide.instructions.length} onClick={()=>{navigate(0);modal.current.showModal();window.speechSynthesis?.getVoices()}}>
        {draft.steps?'Cook along':'Follow rows'}
      </button>
      <button disabled={disabled} onClick={()=>downloadHTML(guideHTML(clip.title,guide),guide.category+'.html')}>Download HTML</button>
      <button disabled={disabled} onClick={()=>{print(true);requestAnimationFrame(()=>requestAnimationFrame(()=>{window.print();print(false)}))}}>Print / PDF</button>
    </div>
    <dialog ref={modal} aria-label="Follow instructions" onClose={stop}>
      {step && <>
        <div className="recipeHead"><b>{guide.category} · {index+1} / {guide.instructions.length}</b>
          <button onClick={()=>modal.current.close()}>Close</button></div>
        <progress value={index+1} max={guide.instructions.length}/>
        <h3>{step.label}</h3><p>{step.body}</p>
        {step.items.map((item,i)=><span key={i}>{item}</span>)}
        {step.note && <p className="hint">{step.note}</p>}
        <div className="tools">
          {clip.bytes>0 && step.start!=null && <button onClick={()=>{
            stop();player.current.currentTime=step.start
            player.current.play().catch(()=>setIssue('Cannot play this clip.'))
          }}>Replay source</button>}
          <button onClick={reading?stop:speak}>{reading?'Stop':'Read aloud'}</button>
        </div>
        {issue && <span role="alert">{issue}</span>}
        <div className="tools"><button disabled={!index} onClick={()=>navigate(index-1)}>Previous</button>
          <button onClick={()=>index+1===guide.instructions.length?modal.current.close():navigate(index+1)}>
            {index+1===guide.instructions.length?'Finish':'Next'}</button></div>
      </>}
    </dialog>
    {printing && createPortal(<div className="printBook paper">
      <b>Andaaz Se · {guide.category}</b><h1>{clip.title}</h1>
      <ul>{guide.materials.map(([key,val],i)=><li key={i}>{key} — {val}</li>)}</ul>
      {guide.instructions.map((s,i)=><section key={i}><b>{s.label}</b><p>{s.body}</p><small>{s.note}</small></section>)}
      {guide.script&&<><h2>English script</h2><p>{guide.script}</p></>}
    </div>,document.body)}
  </div>
}
