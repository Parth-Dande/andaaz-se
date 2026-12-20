import StoryArt from './StoryArt'
import {readDraftResponse,requestJob} from './draftResponse.js'
import {EnglishDraft,useEnglishDraft} from './EnglishDraft'
import Bedrock from './Bedrock'
import React, {useRef, useState} from 'react'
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
    {art&&page.scene==='custom'?<StoryArt plan={book.artwork} scene={art}/>:page.scene==='frame'?<img src={base+'/frame?at='+page.frame} alt="Selected video frame"/>:<Illustration scene={page.scene}/>}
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
  const canDraw=bedrock?.region==='ap-south-1'
  const [changes,setChanges]=useState('')
  const [artStatus,setArtStatus]=useState('')
  const [drawing,setDrawing]=useState('')
  const custom=book?.artwork?.scenes.find(s=>s.page===index+1)
  async function draw(draft,onePage=false){
    setDrawing(onePage?'Drawing page '+(index+1)+'…':'Illustrating '+draft.pages.length+' pages…')
    setArtStatus('')
    try{
      const payload={pages:draft.pages.map(p=>p.body)}
      if(onePage)Object.assign(payload,{page:index+1,changes,current:draft.artwork||null})
      const {artwork,cached,usage}=await requestJob(base,'illustrations',bedrock.region,payload)
      if(!artwork?.scenes?.length)throw Error('No drawing was returned.')
      const pages=draft.pages.map((p,i)=>onePage&&i!==index?p:{...p,scene:'custom',frame:null})
      update({...draft,pages,artwork})
      setChanges('')
      setArtStatus(cached?'Illustrations loaded from this device.':usage?.estimatedUSD!=null?
        'Art · '+usage.inputTokens+' in / '+usage.outputTokens+' out · Est. $'+usage.estimatedUSD.toFixed(5):'Illustration ready.')
    }catch(e){
      setArtStatus('Artwork unavailable. '+e.message+' You can keep editing and save this book.')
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
  const flow=useEnglishDraft({clip,editor:'story',bedrock,choice,api,onSaved,setText,
    async apply(result){
      update(result);select(0);setChanges('')
      if(canDraw)await draw(result)
    }})
  function open(){
    dialog.current.showModal()
    show(true)
    if(status==='Unsaved edits') return
    run(async()=>{
      const data=await api()
      setText(data.draft?.text || data.source)
      setBook(data.draft);setArtStatus('');setChanges('')
      select(0)
      setStatus('')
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
    <button className="cook launch" disabled={busy} onClick={open}><BookOpen size={17}/> {clip.mode==='Kahaani'||clip.book_saved?'Open storybook':'Make a storybook'}</button>
    <dialog ref={dialog} aria-label="Kahaani storybook" onClose={()=>{player.current?.pause();show(false)}}>
      <div className="recipeHead"><b>Kahaani</b><span role="status">{busy?(drawing||flow.progress||'Working…'):status}</span>
        <button aria-label="Close storybook" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <h2>{book?.title||clip.title}</h2>
      <fieldset disabled={busy} className={book?"recipeGrid hasPages":"recipeGrid"}>
        <div>
          {clip.bytes===0?<span className="exampleTag">{clip.mime==='text/plain'?'Text example':'Written notes'} · No recording</span>:React.createElement(video?'video':'audio',{src:base,controls:true,preload:'metadata',ref:player})}
          <h3>{clip.bytes?'Family recording':'Family story'}</h3>
          <details className="sourceWords" open={!book || !!error}>
          <summary>Review or correct source words</summary>
          <span>Check names and quotes.{clip.bytes>0 && ' Add [mm:ss] before a line to link it to the recording.'}</span>
          <textarea aria-label="Story transcript" dir="auto" rows={7} maxLength={12000} placeholder="Type or paste the source words" value={text} onChange={e=>editText(e.target.value)}/>
          <EnglishDraft flow={flow} clip={clip} bedrock={bedrock} text={text} run={run} busy={busy}
            existing={book} label="storybook"/>
          <button disabled={!text.trim()} className="cook" onClick={()=>{
            if(book && !confirm('Rebuild as three local pages? This replaces the current page edits and illustrations.')) return
            run(async()=>{update(await api('','POST',{text}));select(0);setArtStatus('');setChanges('')})
          }}>{bedrock?'Build locally':book?'Rebuild from transcript':'Create three pages'}</button>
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
        <div>
          {!book?<><Illustration scene="snow"/><h3>{bedrock?'An illustrated story in their own words':'Three pages in their own words'}</h3><p>{bedrock?'Longer stories get six pages. Short stories get three. Review each scene before printing.':'Turn a memory into a book, choose an illustration for each page and print a family copy.'}</p></>:<>
            <label>Book title<input value={book.title} maxLength={100} onChange={e=>update({...book,title:e.target.value})}/></label>
            <div className="tools">{book.pages.map((_,i)=><button key={i} aria-pressed={index===i} onClick={()=>{select(i);setChanges('')}}>Page {i+1}</button>)}</div>
            {drawing&&<div className="artProgress" role="status"><progress aria-label="Illustration progress"/>{drawing}</div>}
            <Sheet book={book} index={index} base={base}/>
            {artStatus&&<span className="artStatus" role="status">{artStatus}</span>}
            <div className="tools">
              <select aria-label="Illustration" value={page.scene} onChange={e=>patch({scene:e.target.value,frame:null})}>
                {custom&&<option value="custom">Story illustration</option>}
                {Object.entries(scenes).map(([k,v])=><option key={k} value={k}>{v}</option>)}
                {page.scene==='frame' && <option value="frame">Video · {page.frame}s</option>}
              </select>
              {video && <button onClick={()=>run(pickFrame)}>Use current frame</button>}
            </div>
            {canDraw&&<div className="artTools">
              <label>Illustration changes · optional
                <input maxLength={200} value={changes} onChange={e=>setChanges(e.target.value)}
                  placeholder="Describe a change for this page"/>
              </label>
              <button disabled={!!incomplete} onClick={()=>run(()=>draw(book,true))}>
                {custom?'Regenerate illustration':'Illustrate this page'}
              </button>
              {!book.artwork&&<button disabled={!!incomplete||!!changes.trim()} onClick={()=>run(()=>draw(book))}>Illustrate all pages</button>}
              <span>One Nova Pro request via Mumbai. Charges may apply. Save to keep your changes.</span>
            </div>}
            <label>Page {index+1} text<textarea dir="auto" rows={4} maxLength={4000} value={page.body} onChange={e=>patch({body:e.target.value})}/></label>
            <label className="retelling"><input type="checkbox" checked={page.fictional} onChange={e=>patch({fictional:e.target.checked})}/> Mark this page as a fictional retelling</label>
            {bedrock && <Bedrock route={bedrock} editor="story" clip={clip} player={player} draft={book} apply={update} disabled={busy||book.text!==text}/>}
            {changed && <span>Rebuild the book to apply transcript changes.</span>}
            <div className="tools"><button disabled={incomplete} className="cook" onClick={()=>run(async()=>{
              await api('','PUT',book);setStatus('Book saved locally');onSaved()
            })}>Save book</button>
            <button className="cook" disabled={incomplete} onClick={()=>run(print)}><Printer size={16}/> Print / PDF</button></div>
            <button disabled={incomplete} onClick={()=>run(()=>standalone(printRoot.current,book.title))}>Download offline book (.html)</button>
            <span>Includes the page text and illustrations, including any selected video frames. The recording and transcript stay here.</span>
          </>}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </dialog>
    {visible && book && createPortal(<div className="printBook" ref={printRoot}>
      {book.pages.map((_,i)=><Sheet key={i} book={book} index={i} base={base}/>)}
    </div>,document.body)}
  </div>
}
