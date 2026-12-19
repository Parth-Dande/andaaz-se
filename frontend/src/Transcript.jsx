import React, {useState} from 'react'

export function Transcript({clip, cloud, refresh}) {
  const [language,setLanguage]=useState(clip.language || 'hi-IN')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const pending=['PENDING','CLEANUP'].includes(clip.state)
  async function run(start) {
    if(start && !confirm('With permission from the speakers, send up to 60 seconds of audio to AWS in '+cloud.region+'? Usage may incur charges.')) return
    setBusy(true)
    setMessage('')
    try {
      const url='/api/clips/'+clip.id
      if(start){
        const res=await fetch(url+'/transcribe',{method:'POST',headers:{'X-Andaaz-Action':'transcribe'},body:new URLSearchParams({language})})
        if(!res.ok) throw Error((await res.json()).detail)
      }
      for(let i=0;i<30;i++){
        if(start || i>0) await new Promise(resolve=>setTimeout(resolve,4000))
        const res=await fetch(url+'/sync',{method:'POST'})
        const job=await res.json()
        if(!res.ok) throw Error(job.detail)
        if(job.state!=='PENDING') return
      }
      setMessage('Still processing. Check status again shortly.')
    } catch(e) {
      setMessage(e.message)
    } finally {
      setBusy(false)
      await refresh().catch(()=>setMessage('Reconnect to the local server and refresh.'))
    }
  }
  return <section className="transcript">
    {clip.result && <>
      <b>Transcript · {clip.language}</b>
      <p>{clip.result.text || 'No speech detected.'}</p>
      {clip.result.words.length>0 && <details><summary>Jump to a word</summary>
        {clip.result.words.map((word,i)=><button key={i} onClick={e=>{
          const player=e.currentTarget.closest('.clip').querySelector('audio,video')
          player.currentTime=word.start
          player.play().catch(()=>setMessage('Press play to hear this word.'))
        }}>{word.start.toFixed(1)}s · {word.text}</button>)}
      </details>}
    </>}
    {clip.state!=='DONE' && <>
      {clip.state==='FAILED' && <span>Transcription failed. Check the recording and AWS setup before retrying.</span>}
      {clip.state==='CLEANUP' && <span>Transcript saved. AWS cleanup pending.</span>}
      {!cloud.enabled ? <span>AWS transcription is off. See the README for setup.</span> :
      <><span>Amazon Transcribe · {cloud.region} · 1–60 seconds</span>
        {!pending && <select aria-label="Spoken language" disabled={busy} value={language} onChange={e=>setLanguage(e.target.value)}>
          <option value="hi-IN">Hindi</option><option value="en-IN">English (India)</option><option value="en-US">English (US)</option>
        </select>}
        <button disabled={busy} onClick={()=>run(!pending)}>{busy?'Checking AWS…':pending?'Check status':'Transcribe audio'}</button>
      </>}
    </>}
    {message && <span role="alert">{message}</span>}
  </section>
}
