import React,{useRef,useState,useEffect} from 'react'
import {Mic,Square} from 'lucide-react'

export default function Recorder({onFile,onBusy,report,disabled}){
  const active=useRef(null)
  const [seconds,setSeconds]=useState(0)
  const [recording,setRecording]=useState(false)
  useEffect(()=>()=>{
    const session=active.current
    if(session){
      clearInterval(session.timer)
      session.stream.getTracks().forEach(t=>t.stop())
      active.current=null
    }
  },[])
  async function start(){
    report('')
    onBusy(true)
    let stream
    try{
      const mimeType=['audio/webm;codecs=opus','audio/mp4'].find(t=>window.MediaRecorder?.isTypeSupported(t))
      if(!mimeType||!navigator.mediaDevices?.getUserMedia) throw Error()
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      const recorder=new MediaRecorder(stream,{mimeType})
      const pieces=[]
      const session={stream,recorder}
      active.current=session
      recorder.ondataavailable=e=>{if(e.data.size)pieces.push(e.data)}
      recorder.onerror=()=>{session.failed=true}
      recorder.onstop=()=>{
        clearInterval(session.timer)
        stream.getTracks().forEach(t=>t.stop())
        if(active.current!==session)return
        active.current=null
        setRecording(false)
        onBusy(false)
        if(!pieces.length||session.failed) return report('Recording failed. Try again or upload a file.')
        onFile(new File(pieces,[mimeType.includes('mp4')?'Voice note.m4a':'Voice note.webm'],{type:mimeType}))
      }
      recorder.start()
      const started=Date.now()
      setSeconds(0)
      setRecording(true)
      session.timer=setInterval(()=>{
        const elapsed=Math.floor((Date.now()-started)/1000)
        setSeconds(elapsed)
        if(elapsed>=599 && recorder.state==='recording') recorder.stop()
      },250)
    } catch{
      stream?.getTracks().forEach(t=>t.stop())
      active.current=null
      onBusy(false)
      report('Microphone unavailable. Allow microphone access or upload a recording.')
    }
  }
  return recording?<button type="button" className="mic live" onClick={()=>{
    const r=active.current?.recorder
    if(r?.state==='recording')r.stop()
  }}><Square size={15}/> Stop recording · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</button>:
    <button type="button" className="mic" disabled={disabled} onClick={start}><Mic size={17}/> Record a voice note</button>
}
