export async function readDraftResponse(response){
  let data
  try{data=await response.json()}catch{}
  if(!data || typeof data!=='object'){
    const status=response.status?' (HTTP '+response.status+')':''
    throw Error('The app received an incomplete response'+status+'. Your source words are unchanged.')
  }
  if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Check the source words and length.')
  return data
}

// A dropped connection must never silently repeat a paid POST.
export async function requestDraft(base,editor,region,text,progress){
  return requestJob(base,'english-'+editor,region,{text},progress)
}

export async function requestJob(base,route,region,body,progress){
  try{return await submitJob(base,route,region,body,progress)}finally{usageChanged()}
}

export function usageChanged(){
  if(typeof window!=='undefined')window.dispatchEvent(new window.Event('demo-usage'))
}

async function submitJob(base,route,region,body,progress){
  const job=crypto.randomUUID()
  const url=base+'/'+route+'?region='+encodeURIComponent(region)+'&job='+job
  let response
  try{
    response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Andaaz-Action':'bedrock'},
      body:JSON.stringify(body)})
  }catch{ /* Check whether the server accepted the request. */ }
  if(response && response.status!==202)return readDraftResponse(response)
  let misses=0
  for(let count=0;count<420;count++){
    await new Promise(resolve=>setTimeout(resolve,1000))
    const current=await fetch(base+'/generation/'+job).catch(()=>null)
    if(current?.status===202){
      const data=await current.json().catch(()=>null)
      if(data?.phase)progress?.(data.phase)
      misses=0
      continue
    }
    if(current && !current.ok)return readDraftResponse(current)
    if(current){
      try{return await readDraftResponse(current)}catch{ /* Retry reading the existing result only. */ }
    }
    if(++misses>=30)break
    progress?.('Reconnecting to the existing job…')
  }
  throw Error('Could not retrieve the draft. Your source words are unchanged. Check the local server before starting another generation.')
}
