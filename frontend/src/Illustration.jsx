import React from 'react'

function Fir({x,y,size=1}){
  return <g transform={'translate('+x+' '+y+') scale('+size+')'}>
    <path d="M0 -22V4" stroke="#754731" strokeWidth="8"/>
    <path d="M0 -118L-30 -58H-19L-46 -16H46L19 -58H30Z" fill="#185356"/>
    <path d="M0 -118L-21 -75L-6 -85L0 -79L8 -89L20 -77Z" fill="#fff8e8"/>
  </g>
}

function Cup({x,y,colour}){
  return <g transform={'translate('+x+' '+y+')'}>
    <path d="M41 -30C96 -46 96 24 35 10" stroke={colour} fill="none" strokeWidth="12"/>
    <path d="M-55 -43H55Q55 35 12 39H-12Q-55 35 -55 -43" fill={colour}/>
    <ellipse cy="-43" rx="55" ry="12" fill="#fff3d7"/>
    <ellipse cy="-41" rx="48" ry="8" fill="#8e4228"/>
    <path d="M-41 -10Q0 12 41 -10" fill="none" stroke="#ffdaa2" strokeWidth="6"/>
    {[-12,12].map(n=><path key={n} d={'M'+n+' -64q-18 -12 0 -27t0 -28'} stroke="#fff3d7" strokeWidth="6" fill="none" strokeLinecap="round"/>)}
  </g>
}

export default function Illustration({scene}){
  const night=scene==='stars'
  const indoors=scene==='tea'||scene==='yarn'
  const descriptions={snow:'A snow-covered cottage among fir trees',stars:'Stars over a moonlit village',tea:'Two steaming cups by a window',yarn:'Knitting needles and a ball of wool'}
  return <svg viewBox="0 0 600 320" role="img" aria-label={descriptions[scene]} xmlns="http://www.w3.org/2000/svg">
    <rect width="600" height="320" fill={night?'#203555':indoors?'#b9583f':'#edb579'}/>
    <circle cx="428" cy="80" r="45" fill="#fff0bf"/>
    {night && <circle cx="445" cy="66" r="40" fill="#203555"/>}
    <path d="M0 193L135 45L224 142L330 31L530 202L600 114V320H0" fill={night?'#405277':'#8ba9ac'}/>
    <path d="M84 101L135 45L186 101L146 85L127 103L119 83ZM260 104L330 31L402 93L359 81L327 100L303 74Z" fill="#fff5df"/>
    <path d="M0 159Q240 132 367 217Q498 161 600 190V320H0" fill="#c3d8cf"/>
    {[30,104,211,450,536,585].map((x,i)=><Fir key={x} x={x} y={219+i%3*10} size={0.56+i%3*0.21}/>)}
    <path d="M0 224Q184 175 390 236T600 236V320H0" fill="#fffbec"/>
    <path d="M217 245V182L278 137L338 182V245Z" fill="#b84a35"/>
    <path d="M201 190L278 133L354 190" fill="none" stroke="#6a362b" strokeWidth="18"/>
    <path d="M200 180L278 123L356 180" fill="none" stroke="#fff5df" strokeWidth="13" strokeLinecap="round"/>
    <path d="M238 245V201H264V245" fill="#63322e"/>
    <rect x="283" y="192" width="34" height="30" fill="#ffc45e"/>
    <path d="M300 192V222M283 207H317" stroke="#a64335" strokeWidth="4"/>
    {Array.from({length:38},(_,i)=><circle key={i} cx={(i*107+12)%600} cy={(i*37+7)%170} r={i%4===0?3:1.6} fill="#fffadc"/>)}
    {night && [76,193,377,504].map((x,i)=><path key={x} transform={'translate('+x+' '+(30+i%2*37)+')'} d="M0 -14L3 -3L11 0L3 3L0 14L-3 3L-11 0L-3 -3Z" fill="#ffdd86"/>)}
    {!indoors && <><Fir x={86} y={303} size={1.66}/><Fir x={487} y={324} size={1.4}/><Fir x={557} y={297} size={1.88}/></>}
    {indoors && <>
      <path d="M0 0H60V230H0ZM540 0H600V230H540ZM292 0H308V240H292ZM0 96H600V111H0Z" fill="#733637"/>
      <rect y="218" width="600" height="102" fill="#cf7547"/>
      <ellipse cx="310" cy="273" rx="216" ry="20" fill="#a94f39"/>
      {scene==='tea'?<><Cup x={206} y={224} colour="#255169"/><Cup x={387} y={236} colour="#397d88"/></>:
      <g fill="none" strokeLinecap="round">
        <path d="M313 221L215 50M352 210L470 64" stroke="#63362b" strokeWidth="11"/>
        <path d="M302 251C175 317 232 208 118 267" stroke="#99343e" strokeWidth="9"/>
        <circle cx="316" cy="201" r="82" fill="#a8343f"/>
        {[0,1,2,3,4].map(i=><ellipse key={i} cx="316" cy="201" rx={74-i*11} ry="76" transform="rotate(-38 316 201)" stroke="#e97763" strokeWidth="5"/>)}
        <path d="M246 225Q315 160 383 163M256 241Q315 180 394 182M271 257Q325 196 396 201" stroke="#ffb073" strokeWidth="10"/>
      </g>}
    </>}
  </svg>
}
