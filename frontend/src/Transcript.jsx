import {transcribeAWS} from './recipeFlow.js'
import React, {useState} from 'react'

export function Transcript({clip, cloud, refresh}) {
  const [language,setLanguage]=useState(clip.language || 'hi-IN')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const pending=['PENDING','CLEANUP'].includes(clip.state)
  async function run(start) {
    if(start && !confirm('With permission from the speakers, send up to 10 minutes of audio to AWS in '+cloud.region+'? Usage may incur charges.')) return
    setBusy(true)
    setMessage('')
    try {
      await transcribeAWS(clip.id,language,start)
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
      <><span>Amazon Transcribe · {cloud.region} · 1 second to 10 minutes</span>
        {!pending && <select aria-label="Spoken language" disabled={busy} value={language} onChange={e=>setLanguage(e.target.value)}>
          <option value="hi-IN">Hindi</option><option value="en-IN">English (India)</option><option value="en-US">English (US)</option>
        </select>}
        <button disabled={busy} onClick={()=>run(!pending)}>{busy?'Checking AWS…':pending?'Check status':'Transcribe audio'}</button>
      </>}
    </>}
    {message && <span role="alert">{message}</span>}
  </section>
}
