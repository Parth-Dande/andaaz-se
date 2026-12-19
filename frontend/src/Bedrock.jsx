import React,{useState} from 'react'

const fields={recipe:['steps','text'],pattern:['rows','stitches'],story:['pages','body']}

export default function Bedrock({route,clip,editor,draft,apply,player,disabled}){
  const [busy,setBusy]=useState(false)
  const [message,report]=useState('')
  const [proposal,setProposal]=useState(null)
  const [photo,include]=useState(false)
  const [collection,key]=fields[editor]
  async function review(){
    const frame=photo?player.current.currentTime:null
    if(!confirm('Send the current '+editor+' lines'+(editor==='pattern'?' and stitch checks':'')+(photo?' and one video frame at '+frame.toFixed(1)+'s':'')+' to Amazon Bedrock for processing in '+route.label+'? Usage may incur charges.'))return
    setBusy(true)
    report('')
    setProposal(null)
    try{
      const res=await fetch('/api/clips/'+clip.id+'/bedrock/'+editor,{
        method:'POST',headers:{'Content-Type':'application/json','X-Andaaz-Action':'bedrock'},
        body:JSON.stringify({draft,frame,region:route.region})
      })
      const data=await res.json()
      if(!res.ok)throw Error(typeof data.detail==='string'?data.detail:'Review unavailable. Check your draft.')
      setProposal({...data,original:draft})
    }catch(e){report(e.message)}finally{setBusy(false)}
  }
  return <section className="awsReview">
    <b>Amazon Bedrock · Nova Lite · {route.label}</b>
    {editor==='recipe' && clip.mime.startsWith('video/') && <label>
      <input type="checkbox" checked={photo} onChange={e=>include(e.target.checked)}/> Include current video frame
    </label>}
    <button disabled={disabled||busy||!draft[collection].length} onClick={review}>{busy?'Reviewing…':'Suggest edits with Bedrock'}</button>
    {message && <span role="alert">{message}</span>}
    {proposal && proposal.original===draft && !disabled && <>
      <p>{proposal.review}</p>
      <ol>{proposal.draft[collection].map((item,i)=><li key={i}>{item[key]}
        {proposal.checks[i] && <span>{proposal.checks[i].message}</span>}</li>)}</ol>
      <span>Verify all details before saving. This replaces the draft’s {editor==='story'?'page text':editor==='recipe'?'instructions':'stitch notation'}.</span>
      <div className="tools">
        <button onClick={()=>{apply(proposal.draft);setProposal(null)}}>Apply edits</button>
        <button onClick={()=>setProposal(null)}>Discard</button>
      </div>
    </>}
  </section>
}
