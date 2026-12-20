import {requestDraft} from './draftResponse.js'
import React, {useState} from 'react'
import {transcribeAWS} from './recipeFlow'

// Only invoked by a disclosed creation action. Opening an existing draft is local.
export function useEnglishDraft({clip,editor,bedrock,choice,api,onSaved,setText,apply}){
  const [progress,setProgress]=useState('')
  const [language,setLanguage]=useState(choice==='en'?'hi-IN':choice||'hi-IN')
  async function generate(source){
    const pending=['PENDING','CLEANUP'].includes(clip.state)
    try{
      if(!source.trim() && clip.bytes && clip.state!=='DONE'){
        setProgress('Transcribing with AWS…')
        try{
          await transcribeAWS(clip.id,language,!pending)
          source=(await api()).source
          setText(source)
          if(!source.trim()) throw Error('No speech detected. Enter the source words to continue.')
          return
        }finally{await onSaved()}
      }
      if(!source.trim()) throw Error('No speech detected. Enter the source words to continue.')
      setProgress('Translating your words')
      const result=await requestDraft('/api/clips/'+clip.id,editor,bedrock.region,source,setProgress)
      setProgress('Preparing the storybook…')
      await apply(result)
    }finally{setProgress('')}
  }
  return {progress,language,setLanguage,generate}
}

export function EnglishDraft({flow,clip,bedrock,text,run,busy,existing,label,bridge=false}){
  if(!bedrock)return null
  const audio=!text.trim() && clip.bytes>0 && clip.state!=='DONE'
  return <div className="englishDraft">
    {audio && !['PENDING','CLEANUP'].includes(clip.state) &&
      <select aria-label="AWS spoken language" value={flow.language} disabled={busy} onChange={e=>flow.setLanguage(e.target.value)}>
        <option value="hi-IN">Hindi / Hinglish</option><option value="en-IN">English (India)</option>
        <option value="en-US">English (US)</option><option value="auto">Detect language</option>
      </select>}
    {audio?<span>Amazon Transcribe processes the recording. Review the words before generation. Charges may apply.</span>:<span>Bedrock ({bedrock.label}) translates the text and creates an English {label}. {!bridge&&bedrock.region==='ap-south-1'?'Two text calls plus one cover call, with one possible recovery call':'Two calls'} may incur charges.</span>}
    <button className="cook" disabled={busy||(!text.trim()&&!audio)} onClick={()=>{
      if(existing&&!confirm('Replace current edits with a new English '+label+'?'))return
      run(()=>flow.generate(text))
    }}>{audio?'Transcribe audio':(existing?'Rebuild':'Create')+' English '+label}</button>
  </div>
}
