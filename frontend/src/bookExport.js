// Export only page contents. No transcript, media URLs, scripts or local file paths.
export async function renderBook(root,title){
  const content=root.cloneNode(true)
  await Promise.all([...content.querySelectorAll('img')].map(async img=>{
    const response=await fetch(img.getAttribute('src'))
    if(!response.ok || response.headers.get('content-type')!=='image/jpeg'){
      throw Error('A picture is unavailable. Check the page before downloading.')
    }
    const file=await response.blob()
    img.src=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(Error('Unable to embed the image.'))
      reader.readAsDataURL(file)
    })
  }))
  const doc=document.implementation.createHTMLDocument(title)
  const meta=doc.createElement('meta')
  meta.setAttribute('charset','utf-8')
  doc.head.prepend(meta)
  const policy=doc.createElement('meta')
  policy.httpEquiv='Content-Security-Policy'
  policy.content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"
  doc.head.append(policy)
  const viewport=doc.createElement('meta')
  viewport.name='viewport'
  viewport.content='width=device-width, initial-scale=1'
  doc.head.append(viewport)
  const style=doc.createElement('style')
  style.textContent=`
    body{background:#efe6d6;color:#372924;margin:0}
    section{max-width:680px;margin:4vw auto;padding:5%;background:#fffaf0;overflow-wrap:anywhere}
    .folioTop{display:flex;justify-content:space-between;gap:1em;margin-bottom:1.3em;color:#22564d}
    small,b{font:15px system-ui}small{flex-shrink:0}b{font-weight:700}
    svg,img{display:block;width:100%;max-height:56vh;object-fit:contain}
    .bridgeScene{aspect-ratio:1600/1076;overflow:hidden}
    .bridgeScene img{width:100%;height:auto;max-height:none}
    p{white-space:pre-wrap;font:clamp(19px,3vw,28px)/1.6 Georgia,serif}
    @media print{body{background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}svg,img{max-height:110mm;break-inside:avoid}section{margin:0;padding:0}section+section{break-before:page}.bridgeScene{max-width:155mm;margin:auto;break-inside:avoid}p{font-size:15pt}}
  `
  doc.head.append(style)
  doc.body.append(content)
  return '<!doctype html>'+doc.documentElement.outerHTML
}

export async function standalone(root,title){
  const html=await renderBook(root,title)
  downloadHTML(html,"Kahaani.html")
}

export function downloadHTML(html,filename){
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
  const link=document.createElement('a')
  link.download=filename
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
