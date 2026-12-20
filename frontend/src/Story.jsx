import {bridgeImage,bridgeScenes,isBridgeTitle,prepareBridge} from './bridge'
import Progress from './Progress'
import StoryArt from './StoryArt'
import {readDraftResponse,requestJob} from './draftResponse.js'
import {EnglishDraft,useEnglishDraft} from './EnglishDraft'
import Bedrock from './Bedrock'
import React, {useRef, useState, useLayoutEffect} from 'react'
import {createPortal} from 'react-dom'
import {BookOpen, X, Printer, Play} from 'lucide-react'
import Illustration from './Illustration'
import './story.css'
import {standalone} from './bookExport'

const scenes={snow:'Snowy cottage',tea:'Tea by the window',stars:'Moonlit hills'}
export function Sheet({book,index,base}){
  const page=book.pages[index]
  const art=book.artwork?.scenes.find(s=>s.page===index+1)
  return <section className="folio">
    <div className="folioTop"><b>{book.title}</b><small>0{index+1} / 0{book.pages.length}</small></div>
    {page.scene==='bridge'?<div className="bridgeScene">
      <img src={bridgeImage(index)} alt={bridgeScenes[index]}/>
    </div>:art&&page.scene==='custom'?<StoryArt plan={book.artwork} scene={art}/>:page.scene==='frame'?<img src={base+'/frame?at='+page.frame} alt="Selected video frame"/>:<Illustration scene={page.scene}/>}
    <p dir="auto">{page.body}</p>
    <small>{page.fictional?'Fictional retelling':'Family memory'} · {page.start!=null?'Source '+page.start+'s':'From the transcript'}</small>
  </section>
}

export default function Story({clip,onSaved,bedrock,autoCreate,choice}){
  const dialog=useRef()
  const player=useRef()
  const printRoot=useRef()
  const base='/api/clips/'+clip.id
  const [text,setText]=useState('')
  const [book,setBook]=useState(null)
  const [index,select]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,report]=useState('')
  const [status,setStatus]=useState('')
  const [visible,show]=useState(false)
  const page=book?.pages[index]
  const bridge=clip.mode==='Kahaani'&&isBridgeTitle(clip.title)
  const canDraw=!bridge&&bedrock?.region==='ap-south-1'
  const illustrated=bridge||canDraw
  const [changes,setChanges]=useState('')
  const [artStatus,setArtStatus]=useState('')
  const [drawing,setDrawing]=useState('')
  // Keep the finished page in view when the progress panel changes height.
  useLayoutEffect(()=>{
    if(dialog.current?.open && book && !drawing)dialog.current.scrollTop=0
  },[drawing,index,book?.artwork])
  const custom=book?.artwork?.scenes.find(s=>s.page===index+1)
  async function draw(draft,onePage=false){
    if(dialog.current)dialog.current.scrollTop=0
    const cover=!onePage||index===0
    setDrawing(cover?'Illustrating the story cover':'Drawing page '+(index+1)+'…')
    setArtStatus('')
    try{
      const payload={pages:draft.pages.map(p=>p.body),cover,title:draft.title}
      if(onePage)Object.assign(payload,{page:index+1,changes,current:draft.artwork||null})
      const {artwork,cached,failed}=await requestJob(base,'illustrations',bedrock.region,payload,setDrawing)
      if(!artwork?.scenes?.length)throw Error('No drawing was returned.')
      const pages=draft.pages.map((p,i)=>i===(onePage?index:0)&&artwork.scenes.some(s=>s.page===i+1)?{...p,scene:'custom',frame:null}:p)
      const illustrated={...draft,pages,artwork}
      update(illustrated)
      setChanges('')
      setArtStatus(cached?'Saved illustrations loaded.':failed?.length?
        'No drawing for page '+failed.join(', ')+'. Open the page and choose Illustrate this page.':cover?'Cover ready. Later pages use local art unless you choose a custom picture.':'Illustration ready.')
      return illustrated
    }catch(e){
      setArtStatus(e.message+' You can still save the book.')
    }finally{setDrawing('')}
  }
  const video=clip.mime.startsWith('video')
  const changed=book && book.text!==text

  async function api(path='',method='GET',body){
    const res=await fetch(base+'/story'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await readDraftResponse(res)
    return data
  }
  async function run(task){
    setBusy(true)
    report('')
    try{await task()}catch(e){report(e.message)}finally{setBusy(false)}
  }
  async function saveBook(draft){
    setStatus('Saving…')
    const {backup}=await api('','PUT',draft)
    setStatus(backup==='saved'?'Saved locally and in S3':'Saved locally')
    if(backup==='pending')report('S3 backup pending. Your book is saved locally. Choose Save book to retry.')
    await onSaved()
  }
  const flow=useEnglishDraft({clip,editor:'story',bedrock,choice,api,onSaved,setText,
    async apply(result){
      update(result);select(0);setChanges('')
      if(bridge){
        setDrawing('Preparing illustrations')
        try{await prepareBridge()}
        catch{setArtStatus('A picture could not load. Check the local app files.')}
        finally{setDrawing('')}
      }
      const final=canDraw?await draw(result):null
      if(!book){
        try{
          await saveBook(final||result)
        }catch{report('Auto-save failed. Choose Save book to try again.')}
      }
      if(dialog.current)dialog.current.scrollTop=0
    }})
  function open(){
    dialog.current.showModal()
    show(true)
    if(status==='Unsaved edits'||busy) return
    run(async()=>{
      const data=await api()
      setText(data.draft?.text || data.source)
      setBook(data.draft);setArtStatus('');setChanges('')
      select(0)
      setStatus(clip.story_backup==='saved'?'Saved locally and in S3':clip.story_backup==='pending'?'S3 backup pending':'')
      if(autoCreate && !data.draft){
        if(!clip.bytes) await flow.generate(data.source)
        else if(!data.source) await flow.generate('')
      }
    })
  }
  function editText(value){setText(value);setStatus('Unsaved edits')}
  function update(value){setBook(value);setStatus('Unsaved edits')}
  function patch(fields){
    update({...book,pages:book.pages.map((p,i)=>i===index?{...p,...fields}:p)})
  }
  async function pickFrame(){
    const time=Math.floor(player.current.currentTime*1000)/1000
    player.current?.pause()
    const res=await fetch(base+'/frame?at='+time)
    if(!res.ok) throw Error('No frame here. Try an earlier moment or a drawn scene.')
    patch({scene:'frame',frame:time})
  }
  async function print(){
    player.current?.pause()
    await Promise.all([...printRoot.current.querySelectorAll('img')].map(img=>img.decode()))
    window.print()
  }
  const incomplete=busy||changed||!book?.title.trim()||book?.pages.some(p=>!p.body.trim())
  return <div className="rasoi kahaani">
    {busy&&!visible&&<Progress label={drawing||flow.progress||'Opening…'} story={illustrated}/>}
    <button className="cook launch" onClick={open}><BookOpen size={17}/> {clip.mode==='Kahaani'||clip.book_saved?'Open storybook':'Make a storybook'}</button>
    <dialog ref={dialog} aria-label="Kahaani storybook" onClose={()=>{player.current?.pause();show(false)}}>
      <div className="recipeHead"><b>Storybook</b>{busy?<Progress label={drawing||flow.progress||'Working…'} story={illustrated}/>:<span role="status">{status}</span>}
        <button aria-label="Close storybook" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      {!book&&<h2>{text?'Review your story':'Your recording'}</h2>}
      {error&&<p role="alert">{error}</p>}
      <fieldset disabled={busy} className={book?"recipeGrid hasPages":"recipeGrid"}>
        <div>
          {book&&<details className="editPage"><summary>Edit title and page {index+1}</summary>
            <label>Book title<input value={book.title} maxLength={100} onChange={e=>update({...book,title:e.target.value})}/></label>
            <label>Page {index+1} text<textarea dir="auto" rows={4} maxLength={4000} value={page.body} onChange={e=>patch({body:e.target.value})}/></label>
            <label className="retelling"><input type="checkbox" checked={page.fictional} onChange={e=>patch({fictional:e.target.checked})}/> Mark this page as a fictional retelling</label>
            {bedrock && <Bedrock route={bedrock} editor="story" clip={clip} player={player} draft={book} apply={update} disabled={busy||book.text!==text}/>}
          </details>}
          {book&&<details><summary>Choose a different picture</summary>
            <div className="tools">
              <select aria-label="Illustration" value={page.scene} onChange={e=>patch({scene:e.target.value,frame:null})}>
                {bridge&&book.pages.length===6&&<option value="bridge">Bridge scene</option>}
                {custom&&<option value="custom">Story illustration</option>}
                {Object.entries(scenes).map(([k,v])=><option key={k} value={k}>{v}</option>)}
                {page.scene==='frame' && <option value="frame">Video · {page.frame}s</option>}
              </select>
              {video && <button onClick={()=>run(pickFrame)}>Use current frame</button>}
            </div>
          </details>}
          {clip.bytes===0?<span className="exampleTag">{clip.mime==='text/plain'?'Text example':'Written notes'} · No recording</span>:React.createElement(video?'video':'audio',{src:base,controls:true,preload:'metadata',ref:player})}

          <details className="sourceWords" open={!book || !!error}>
          <summary>Review transcript</summary>
          <span>Check names and details before creating the book.{clip.bytes>0 && ' Add [mm:ss] before a line to link it to the recording.'}</span>
          <textarea aria-label="Story transcript" dir="auto" rows={7} maxLength={12000} placeholder="Type or paste the source words" value={text} onChange={e=>editText(e.target.value)}/>
          <EnglishDraft flow={flow} clip={clip} bedrock={bedrock} text={text} run={run} busy={busy}
            existing={book} label="storybook" bridge={bridge}/>
          <button disabled={!text.trim()} className={bedrock?"manual":"cook"} onClick={()=>{
            if(book && !confirm('Rebuild local pages? This replaces the current page edits and illustrations.')) return
            run(async()=>{update(await api('','POST',{text}));select(0);setArtStatus('');setChanges('')})
          }}>{bedrock?'Build locally':book?'Rebuild from transcript':bridge?'Create six pages':'Create three pages'}</button>
          </details>
          {book && <details>
            <summary>Page {index+1} source</summary>
            <blockquote dir="auto">“{page.quote}”</blockquote>
            {clip.bytes>0 && page.start!=null && <button onClick={()=>{
              player.current.currentTime=page.start
              player.current.play().catch(()=>report('Press play to hear the recording.'))
            }}><Play size={12}/> Replay at {page.start}s</button>}
            <span>This excerpt stays linked to the reviewed transcript, even when you edit the page.</span>
          </details>}
        </div>
        {book&&<div className="reader">
            <div className="tools">{book.pages.map((_,i)=><button key={i} aria-pressed={index===i} onClick={()=>{select(i);setChanges('');setArtStatus('')}}>Page {i+1}</button>)}</div>

            {drawing&&!book.artwork?<section className="folio waiting"><b>{book.title}</b><p>{page.body}</p></section>:
              <Sheet book={book} index={index} base={base}/>}
            {artStatus&&<span className="artStatus" role="status">{artStatus}</span>}
            {canDraw&&<div className="artTools">
              {!book.artwork&&<button className="cook" disabled={!!incomplete||!!changes.trim()} onClick={()=>run(()=>draw(book))}>Illustrate cover</button>}
              <details key={index}><summary>Change picture on page {index+1}</summary>
              <label>What should change? (optional)
                <input maxLength={200} value={changes} onChange={e=>setChanges(e.target.value)}
                  placeholder="Add a detail or leave blank"/>
              </label>
              <button disabled={!!incomplete} onClick={()=>run(()=>draw(book,true))}>
                {custom?'Regenerate illustration':'Illustrate this page'}
              </button>
              </details>
              <span>One paid call per picture via Mumbai, plus one if Nova returns a tool error. Page 1 uses the whole story. Later pictures are optional.</span>
            </div>}
            {changed && <span>Rebuild the book to apply transcript changes.</span>}
            <div className="tools bookActions"><button disabled={incomplete} className="cook" onClick={()=>run(async()=>{
              await saveBook(book)
            })}>Save book</button>
            <button className="cook" disabled={incomplete} onClick={()=>run(print)}><Printer size={16}/> Print / PDF</button></div>
            <button disabled={incomplete} onClick={()=>run(()=>standalone(printRoot.current,book.title))}>Download offline book (.html)</button>
            <span>Includes the page text and illustrations, including any selected video frames. The recording and transcript stay here.</span>
        </div>}
      </fieldset>

    </dialog>
    {visible && book && createPortal(<div className="printBook" ref={printRoot}>
      {book.pages.map((_,i)=><Sheet key={i} book={book} index={i} base={base}/>)}
    </div>,document.body)}
  </div>
}
