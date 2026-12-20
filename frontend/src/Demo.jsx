import setupPrompt from './setupPrompt.txt?raw'
import React, {useEffect, useRef, useState} from 'react'
import {AudioLines, BookOpen, ChevronLeft, ChevronRight, X} from 'lucide-react'
import {bridgeScenes, bridgeImage} from './bridge'
import pages from './demoPages.json'
import './demo.css'

const videoUrl=import.meta.env.BASE_URL+'video/aws-hackathon.mp4'
const setupUrl='https://github.com/Parth-Dande/andaaz-se#connect-your-own-aws-account'

function Reader({close}){
  const [index,setIndex]=useState(0)
  const audio=useRef(null)
  const dialog=useRef(null)
  useEffect(()=>{
    const reader=dialog.current
    reader.showModal()
    return ()=>reader.close()
  },[])
  function selectPage(number){
    if(number<0||number>=pages.length)return
    setIndex(number)
    audio.current.currentTime=pages[number].start
  }
  function followAudio(event){
    const seconds=event.currentTarget.currentTime
    setIndex(pages.findLastIndex(page=>page.start<=seconds+0.01))
  }
  return <dialog className="demoReader" ref={dialog} onClose={close} aria-labelledby="demoTitle"
    onKeyDown={event=>{
      if(event.target===audio.current)return
      if(event.key==='ArrowRight')selectPage(index+1)
      if(event.key==='ArrowLeft')selectPage(index-1)
    }}>
    <div className="demoBar">
      <h2 id="demoTitle">Half Built Bridge</h2>
      <a className="walkthrough" href={videoUrl} target="_blank" rel="noreferrer">Watch walkthrough</a>
      <button aria-label="Close demo" onClick={()=>dialog.current.close()}><X size={20}/></button>
    </div>
    <div className="demoSpread">
      <div className="demoArt">
        {pages.map((page,i)=><img key={page.start} hidden={index!==i} src={bridgeImage(i)} alt={bridgeScenes[i]}/>)}
      </div>
      <div className="demoCopy">
        <b>Page {index+1} of {pages.length}</b>
        <p dir="auto" aria-live="polite">{pages[index].body}</p>
        <div className="demoNavigation">
          <button aria-label="Previous page" disabled={!index} onClick={()=>selectPage(index-1)}><ChevronLeft/></button>
          <div>{pages.map((page,i)=><button key={page.start} aria-label={'Page '+(i+1)} aria-current={i===index?'page':undefined} onClick={()=>selectPage(i)}/>)}</div>
          <button aria-label="Next page" disabled={index===pages.length-1} onClick={()=>selectPage(index+1)}><ChevronRight/></button>
        </div>
      </div>
    </div>
    <div className="demoAudio"><label htmlFor="demoVoice"><AudioLines size={18}/> Original voice note</label>
      <audio ref={audio} id="demoVoice" controls preload="metadata" src={import.meta.env.BASE_URL+'bridge/narration.m4a'}
        onTimeUpdate={followAudio} onSeeked={followAudio}/>
    </div>
  </dialog>
}

export function Demo({initial=false}){
  const [open,setOpen]=useState(initial||window.location.hash==='#demo')
  useEffect(()=>{
    function followLink(){setOpen(window.location.hash==='#demo')}
    window.addEventListener('hashchange',followLink)
    return ()=>window.removeEventListener('hashchange',followLink)
  },[])
  function close(){
    setOpen(false)
    if(window.location.hash==='#demo')window.history.replaceState(null,'',window.location.pathname+window.location.search)
  }
  return <>
    <button className="demoButton" onClick={()=>setOpen(true)}><BookOpen size={17}/> Demo</button>
    {open&&<Reader close={close}/>}
  </>
}

export function ConnectAWS(){
  const guide=useRef()
  const promptField=useRef()
  const [copyLabel,setCopyLabel]=useState('Copy AI setup prompt')
  async function copyPrompt(){
    try{
      await navigator.clipboard.writeText(setupPrompt)
      setCopyLabel('Prompt copied')
    }catch{
      promptField.current.focus()
      promptField.current.select()
      setCopyLabel('Selected · Copy with Ctrl+C or ⌘C')
    }
  }
  return <>
    <button className="connectAWS" onClick={()=>guide.current.showModal()}>Connect AWS</button>
    <dialog ref={guide} className="awsGuide" aria-label="Connect your own AWS account">
      <div className="demoBar"><h2>Connect your AWS account</h2><button aria-label="Close setup" onClick={()=>guide.current.close()}><X/></button></div>
      <ol type="A">
        <li>Install the app and AWS CLI on your computer.</li>
        <li>Sign in with your own AWS profile from your terminal. Keep credentials on your computer.</li>
        <li>Start the AWS launcher and open the local app. AWS usage may incur charges.</li>
      </ol>
      <pre>{`export AWS_PROFILE=my-story-app AWS_REGION=ap-south-1
aws login --profile "$AWS_PROFILE" --region "$AWS_REGION"
scripts/start-trial.sh`}</pre>
      <details className="agentSetup">
        <summary>Set up with an AI assistant</summary>
        <textarea aria-label="AI setup prompt" ref={promptField} readOnly rows="7" value={setupPrompt}/>
        <button onClick={copyPrompt}>{copyLabel}</button>
      </details>
      <a href={setupUrl} target="_blank" rel="noreferrer">Open the setup guide</a>
    </dialog>
  </>
}

export function Showcase(){
  return <>
    <header className="brand"><strong><AudioLines/> Andaaz <i>Se</i></strong><div className="brandActions"><ConnectAWS/><Demo initial/></div></header>
    <main className="showcase"><img src={bridgeImage(0)} alt={bridgeScenes[0]}/>
      <h1>Half Built Bridge</h1><p>A village, a mason and a promise to cross the river before the rains.</p>
      <a href="#demo">Read and listen</a> · <a href={videoUrl}>Watch the walkthrough</a>
    </main>
  </>
}
