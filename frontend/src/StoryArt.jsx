import Animal from './Animal'
import React,{useId} from 'react'

// No model-supplied tag names, attributes, CSS, URLs or path strings.
const ink='#433043', cream='#ffefc8'
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:ink
const span=(n,max)=>Number.isFinite(n)?Math.min(max,Math.max(0,n)):0
const repeat=(n,fn)=>Array.from({length:n},(_,i)=><React.Fragment key={i}>{fn(i)}</React.Fragment>)
const noise=(i,seed=0)=>Math.abs(Math.sin((i+1)*103.13+seed)*9876.123)%1
const shade=(v,t)=>'#'+color(v).slice(1).match(/../g).map(h=>Math.round(parseInt(h,16)*(1-Math.abs(t))+(t>0?255*t:0)).toString(16).padStart(2,'0')).join('')
const spark='M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z'

function Cast({actor:a,character:c}){
  if(!c)return null
  if(['rabbit','turtle'].includes(c.look))return <Animal actor={a} character={c}/>
  const skin=color(c.skin),hair=color(c.hair),coat=color(c.coat),accent=color(c.accent)
  const {look}=c,animal=['cat','dog','fox','bear','rabbit','bird'].includes(look)
  const moving=['walk','jump'].includes(a.pose),sitting=a.pose==='sit'
  const right={wave:[92,-220],reach:[112,-166],hold:[73,-121],walk:[80,-101],jump:[100,-206]}[a.pose]||[62,-92]
  const left=a.pose==='hold'?[28,-119]:a.pose==='jump'?[-92,-199]:moving?[-84,-119]:[-54,-92]
  const height=span(a.height,530), scale=height/300
  return <g transform={`translate(${span(a.x,800)} ${span(a.y,600)}) scale(${a.face==='left'?-scale:scale} ${scale})`} strokeLinecap="round" strokeLinejoin="round">
    <ellipse cy="0" rx="86" ry="13" fill="#432640" opacity=".21"/>
    <g transform={sitting?'translate(0 37)':a.pose==='jump'?'translate(0 -25)':''}>
      {[-1,1].map(d=>{
        const x=sitting?65+d*21:d*(moving?54:23),y=sitting?-49:moving&&d<0?-32:-12
        return <g key={d}>
          <path d={`M${d*20} -92 L${x} ${y}`} stroke={d===1?'#364661':'#283445'} strokeWidth="24"/>
          <g transform={`translate(${x} ${y}) rotate(${moving?d*-16:0})`}>
            <path d="M-14 -9H13Q35 -6 29 8H-13Z" fill={shade(accent,-.3)}/>
            <path d="M-12 8 H27" stroke={cream} strokeWidth="5"/>
          </g>
        </g>
      })}
      {look==='bob'&&<path fill={hair} d="M-63 -241Q-86 -143 -51 -134Q8 -112 70 -151L60 -237Z"/>}
      {animal&&look!=='bird'&&<path d="M-30 -84Q-104 -84 -91 -139" fill="none" stroke={skin} strokeWidth="24"/>}
      <path fill={coat} d="M-34 -168Q0 -187 36 -165L54 -70Q4 -49 -55 -70Z"/>
      <path fill={shade(coat,-.15)} d="M-34 -157Q-23 -79 48 -74Q0 -51 -55 -70Z"/>
      <path d="M-48 -79Q-5 -65 48 -79" stroke={accent} strokeWidth="5" fill="none"/>
      {[right,left].map(([x,y],i)=><g key={i}>
        <path d={`M${i?-31:30} -151 Q${i?-60:65} -115 ${x} ${y}`} stroke={i?shade(coat,-.09):coat} strokeWidth="27" fill="none"/>
        <circle cx={x} cy={y} r="13" fill={skin}/>
        <circle cx={x+3} cy={y-9} r="5" fill={skin}/>
      </g>)}
      {[0,1,2].map(i=><circle key={i} cx="9" cy={-130+i*20} r="4" fill={cream}/>)}
      <path fill={accent} d="M-37 -167Q-76 -189 -102 -156L-77 -151L-72 -137Q-61 -167 -28 -144Z"/>
      <path d="M-37 -163Q-4 -146 38 -164" stroke={accent} strokeWidth="19" fill="none"/>
      <g transform={`translate(0 -225) rotate(${a.pose==='wave'||a.pose==='jump'?-9:3})`}>
        {look==='bun'&&<circle cx="-45" cy="-53" r="32" fill={hair}/>}
        {[-1,1].map(d=><g key={d} transform={`scale(${d} 1)`}>
          {look==='braids'&&repeat(4,i=><ellipse cx={55+i*3} cy={18+i*18} rx={15-i} ry="19" fill={hair}/>)}
          {look==='braids'&&<circle cx="64" cy="73" r="9" fill={accent}/>}
          {animal? <g fill={skin}>
            {look==='rabbit'?<ellipse cx="29" cy="-65" rx="16" ry="43"/>:
            look==='dog'?<ellipse cx="53" cy="-3" rx="23" ry="45" fill={hair}/>:
            look==='bear'?<circle cx="42" cy="-40" r="26"/>:
            look!=='bird'&&<path d="M12 -41L62 -78L55 -2Z"/>}
          </g>:<circle cx="56" cy="9" r="14" fill={shade(skin,-.09)}/>}
        </g>)}
        <ellipse rx="61" ry="60" fill={skin}/>
        {!animal&&look!=='bald'&&<path fill={hair} d="M-58 19Q-85 -55 -23 -67Q48 -82 65 -28L60 9Q54 -8 38 -32Q13 -4 -29 -4L-17 -18Q-49 -9 -58 19Z"/>}
        {look==='curly'&&repeat(7,i=><circle cx={Math.cos(i*.5)*53} cy={-Math.sin(i*.5)*37-15} r="20" fill={hair}/>)}
        {animal&&<ellipse cx="13" cy="25" rx="35" ry="23" fill={cream}/>}
        {[-1,1].map(d=><g key={d} transform={`translate(${11+d*24} 10)`}>
          <ellipse cy="16" cx={d*9} rx="11" ry="6" fill="#ef755d" opacity=".55"/>
          <ellipse ry="7" rx="5" fill="#302236"/>
          <circle cx="1.5" cy="-3" r="1.8" fill="white"/>
          {look==='bun'&&<circle cy="1" r="18" stroke={ink} strokeWidth="3" fill="none"/>}
        </g>)}
        {look==='bun'&&<path d="M5 11H17" stroke={ink} strokeWidth="3"/>}
        {animal?<path d="M5 18H24L15 27Z" fill={look==='bird'?'#ea8735':ink}/>:<path d="M14 15L18 20H13" fill="none" stroke={shade(skin,-.22)} strokeWidth="3"/>}
        <path d="M5 31Q16 43 26 30" stroke={ink} strokeWidth="3.6" fill="none"/>
      </g>
    </g>
  </g>
}

function Flower({fill}){
  return <g>{repeat(6,i=><ellipse transform={`rotate(${60*i})`} cy="-13" rx="8" ry="13" fill={fill}/>)}<circle r="8" fill="#ffcf5e"/></g>
}
function Leaves({fill}){
  return <g>{repeat(12,i=><ellipse transform={`rotate(${i*30})`} cy="-21" rx="13" ry="26" fill={shade(fill,noise(i)*.22-.1)}/>)}<circle r="30" fill={fill}/></g>
}

function Detail({kind:k,fill:f}){
  const dark=shade(f,-.26), light=shade(f,.38)
  switch(k){
    case 'trail':return <path d="M-50 -20Q-20 -50 8 -15T50 -24V48Q12 63 -9 32T-50 42Z" fill={f}/>
    case 'finish':return <>
      {[-46,46].map(x=><g key={x}><path d={`M${x} -46V50`} stroke="#704331" strokeWidth="3"/>
        <circle cx={x} cy="-47" r="3" fill={f}/></g>)}
      <path d="M-46 -44Q0 -32 46 -44V-23Q0 -11 -46 -23Z" fill={f}/>
      {repeat(24,i=><rect x={-46+(i%12)*7.67} y={-42+Math.floor(i/12)*8+6*Math.sin((i%12+.5)*Math.PI/12)}
        width="7.8" height="8.1" fill={(i+Math.floor(i/12))%2?cream:ink}/>)}
      <path d="M-46 46H46" stroke={cream} strokeWidth="4" strokeDasharray="5 2"/>
    </>
    case 'key':return <g transform="rotate(-24)" stroke="#754226" strokeWidth="3">
      <path fill={f} d="M-8 -7H46V18H34V6H25V15H13V7H-8Z"/>
      <circle cx="-25" r="20" fill={f}/><circle cx="-25" r="9" fill="#674535"/>
      <path d="M-34 -11Q-24 -18 -18 -13M-5 -3H39" stroke={cream} fill="none"/>
    </g>
    case 'locker':return <>
      <rect x="-50" y="-50" width="100" height="100" rx="5" fill={dark}/>
      <rect x="-46" y="-47" width="91" height="94" fill={f} rx="3"/>
      <path d="M-33 -36H31M-33 -31H31M-33 -26H31M-32 32H30M-32 37H30" stroke={dark} strokeWidth="2"/>
      <rect x="-19" y="-19" width="38" height="8" rx="1" fill={cream}/>
      <path d="M31 0V12" stroke={cream} strokeWidth="7" strokeLinecap="round"/>
    </>
    case 'note':return <g transform="rotate(-10)"><path d="M-43 -49H20L43 -26V47H-43Z" fill={f} stroke="#B38654" strokeWidth="2"/>
      <path d="M20 -49V-26H43" fill={dark}/><path d="M-28 -11H25M-28 3H18M-28 17H8" stroke="#855A37" strokeWidth="4"/></g>
    case 'clock':return <><circle r="49" fill={dark}/><circle r="42" fill={cream}/>
      {repeat(12,i=><path transform={`rotate(${30*i})`} d="M0 -32V-38" stroke={ink} strokeWidth="3"/>)}
      <path d="M-5 -21L0 0L-26 -15" stroke={ink} strokeWidth="5" strokeLinecap="round" fill="none"/><circle r="5" fill={f}/></>
    case 'rain':return <g opacity=".62" stroke={f} strokeWidth=".32" strokeLinecap="round">
      {repeat(156,i=><path d={`M${noise(i,11)*100-50} ${noise(i,15)*100-50}l-1.3 3.4`}/>)}</g>
    case 'tree':case 'pine':return <>
      <path d="M-12 50L-6 -28L4 -29L11 50Z" fill="#824634"/>
      <path d="M-3 40L-1 -20M0 18L23 -8M-2 11L-25 -7" stroke="#ac6942" strokeWidth="4" fill="none"/>
      {k==='pine'?repeat(3,i=><path transform={`translate(0 ${23-i*17}) scale(${1-i*.18})`} fill={shade(f,i*.11-.12)} d="M-49 8L0 -49L49 8Q0 20 -49 8"/>):
      <g transform="translate(0 -14) scale(1 .72)"><Leaves fill={f}/>
        {repeat(35,i=><ellipse cx={noise(i)*70-35} cy={noise(i,4)*65-33} rx="2" ry="5" transform="rotate(30)" fill={i%3?light:dark} opacity=".7"/>)}</g>}</>
    case 'bush':return <Leaves fill={f}/>
    case 'flower':return <><path d="M0 49V-17M0 34Q-42 35 -38 8Q-14 10 0 34M0 28Q20 2 40 10Q32 35 0 28" fill="#457757" stroke="#457757" strokeWidth="3"/><g transform="translate(0 -20)"><Flower fill={f}/></g></>
    case 'house':return <>
      <path fill={light} d="M-39 50V-13L0 -43L39 -13V50Z"/>
      <path fill={dark} d="M18 -21V-47H32V-12Z"/>
      <path fill={f} d="M-50 -4L0 -50L50 -4L44 4L0 -33L-44 4Z"/>
      <path fill={dark} d="M-10 50V26A10 11 0 0 1 10 26V50Z"/>
      {[-25,25].map(x=><g transform={`translate(${x} 19)`} key={x}><rect x="-9" y="-11" width="18" height="22" rx="3" fill="#ffd476" stroke={dark} strokeWidth="2"/><path d="M0 -11V11M-9 0H9" stroke={dark} strokeWidth="2"/></g>)}
      <circle cy="-10" r="8" fill={cream}/></>
    case 'mountain':return <><path d="M-50 50L-4 -50L50 50Z" fill={f}/><path d="M-4 -50L50 50H-10Z" fill={dark}/><path fill={cream} d="M-4 -50L16 -12L4 -17L-3 -8L-10 -20L-20 -14Z"/></>
    case 'cloud':return <path d="M-47 24Q-52 -5 -28 -7C-25 -54 19 -49 24 -14Q55 -13 48 24Q-5 33 -47 24" fill={f}/>
    case 'moon':case 'sun':return <>{[85,68,55].map(r=><circle r={r} key={r} fill={f} opacity=".1"/>)}<circle r="49" fill={f}/></>
    case 'star':return <path d={spark} fill={f} transform="scale(4)"/>
    case 'kite':return <g transform="rotate(14)">
      <path d="M0 35Q-4 70 -35 63T-77 97" stroke={dark} fill="none" strokeWidth="2"/>
      <path d="M-15 54L-31 71L-33 55L-13 69ZM-48 61L-57 82L-67 66L-43 77Z" fill="#e98b39"/>
      <path d="M0 -50L49 -14L0 43L-49 -14Z" fill={f}/>
      <path d="M0 -50V-14H-49ZM0 43V-14H49Z" fill={light}/>
      <path d="M-49 -14H49M0 -50V43" stroke={dark} strokeWidth="2"/></g>
    case 'boat':return <><path d="M-49 13H48L32 45H-27Z" fill={f}/><path d="M-40 26H42M-4 -49V15" stroke={dark} strokeWidth="4"/><path d="M-1 -47L40 6H-1Z" fill="#fff4d9"/><path d="M-10 -36V6H-41Z" fill="#df6f44"/></>
    case 'lantern':return <><circle fill="#ffdb69" r="87" opacity=".16"/><circle fill="#ffdb69" r="60" opacity=".27"/><circle cy="-32" r="15" fill="none" stroke={dark} strokeWidth="4"/><rect x="-34" y="-26" width="68" height="61" rx="15" fill={f}/><ellipse rx="22" ry="24" cy="6" fill="#fff6b5"/><path d="M-40 -23Q0 -48 40 -23V-17H-40ZM-36 33H36V43H-36Z" fill={dark}/></>
    case 'bowl':case 'pot':case 'cup':return <>
      {k==='cup'&&<circle cx="32" cy="1" r="15" stroke={dark} strokeWidth="9" fill="none"/>}
      <path d="M-43 -18Q-38 42 -16 42H15Q38 42 41 -18Z" fill={f}/><ellipse cy="-18" rx="42" ry="8" fill={dark}/><ellipse cy="-17" rx="35" ry="5" fill="#844331"/>
      <path d="M-32 10Q0 22 31 10M-8 -28Q-22 -37 -9 -48M12 -28Q1 -39 16 -48" stroke={cream} strokeWidth="5" fill="none"/></>
    case 'book':return <><rect x="-50" y="-34" width="100" height="80" fill={f} rx="4"/><path d="M-45 -40Q-17 -46 0 -34Q19 -46 45 -38V29Q13 23 0 37Q-16 23 -45 29Z" fill={cream}/><path d="M0 -34V37" stroke={dark} strokeWidth="3"/></>
    case 'ball':case 'balloon':return <><circle r="46" fill={f}/><ellipse cx="-17" cy="-21" rx="10" ry="15" fill={light}/>{k==='balloon'?<path d="M0 45Q-7 63 5 80" stroke={dark} strokeWidth="2" fill="none"/>:<path d="M-45 0Q0 22 45 0M0 -46Q24 0 0 46" stroke={cream} strokeWidth="6" fill="none"/>}</>
    case 'umbrella':return <><path d="M0 -43V37Q-5 58 -15 40" stroke="#784135" strokeWidth="5" fill="none"/><path d="M-50 2Q0 -99 50 2Q25 -12 0 2Q-34 -10 -50 2" fill={f}/><path d="M-19 -4Q0 -87 19 -4Z" fill={light}/></>
    case 'bus':case 'train':return <><rect x="-50" y="-37" width="100" height="71" rx="13" fill={f}/>{repeat(4,i=><rect x={i*23-44} y="-28" width="19" height="28" rx="3" fill={cream}/>)}<path d="M-49 14H49" stroke={light} strokeWidth="6"/>{[-29,29].map(x=><circle key={x} cx={x} cy="35" r="12" fill={ink} stroke={dark} strokeWidth="3"/>)}</>
    case 'table':case 'bench':return <><path d="M-37 50V-5H37V50" fill="none" stroke={dark} strokeWidth="9"/><rect x="-50" y="-13" width="100" height="17" rx="4" fill={f}/>{k==='bench'&&<rect x="-49" y="-44" width="98" height="24" rx="3" fill={f}/>}</>
    case 'window':return <><rect x="-46" y="-46" width="92" height="92" rx="7" fill="#9ad3cd" stroke={f} strokeWidth="7"/><path d="M0 -46V46M-46 0H46" stroke={f} strokeWidth="6"/></>
    case 'cake':return <><rect x="-46" y="-12" width="92" height="54" rx="8" fill={f}/><path d="M-46 10H46M0 -10V-38" stroke={cream} strokeWidth="8"/><ellipse cy="-40" rx="6" ry="10" fill="#ea8734"/></>
    case 'bird':case 'fish':return <><path d="M-48 -25L-10 0L-48 25Z" fill={dark}/><ellipse cy="3" rx="35" ry="24" fill={f}/>{k==='bird'&&<><circle cx="21" cy="-12" r="19" fill={f}/><path d="M37 -14L49 -8L37 -4Z" fill="#ffc442"/></>}<ellipse cx="-8" cy="3" rx="17" ry="11" fill={light}/><circle cx="26" cy={k==='bird'?-14:0} r="3" fill={ink}/></>
    case 'heart':return <path d="M0 47C-95 -22 -24 -69 0 -27C21 -70 95 -22 0 47" fill={f}/>
    case 'bridge':return <path d="M-49 38Q0 -66 49 38" stroke={f} strokeWidth="19" fill="none"/>
    case 'rainbow':return <>{[f,'#efa15e','#f9d782','#6baf9c','#7595bb'].map((v,i)=><path key={i} d={`M${i*7-46} 40Q0 ${i*13-110} ${46-i*7} 40`} strokeWidth="8" stroke={v} fill="none"/>)}</>
    case 'snowman':return <><circle r="31" cy="18" fill={cream}/><circle r="22" cy="-25" fill={cream}/><path d="M-24 -6H24" stroke={f} strokeWidth="8"/><circle cx="-7" cy="-27" r="3"/><circle cx="7" cy="-27" r="3"/></>
    case 'ellipse':return <circle r="50" fill={f}/>
    case 'rect':return <rect x="-50" y="-50" width="100" height="100" rx="3" fill={f}/>
    default:return null
  }
}

function Prop({item}){
  const {kind,x,y,w,h}=item
  return <g transform={`translate(${span(x,800)} ${span(y,600)}) scale(${span(w,800)/100} ${span(h,600)/100})`}>
    {['tree','pine','house','table','bench','bus','train','snowman','boat'].includes(kind)&&
      <ellipse cy="48" rx="52" ry="7" fill="#392332" opacity=".2"/>}
    <Detail kind={kind} fill={color(item.color)}/>
  </g>
}

function Landscape({scene:s,seed}){
  const night=s.light==='night', river=['river','sea'].includes(s.place)
  const land=s.place==='forest'?shade(s.ground,.23):color(s.ground),sky=color(s.sky),mist=night?'#8e93b3':cream
  const distant=shade(land,night?-.48:.22)
  if(s.place==='room')return <>
    {repeat(18,i=><path d={`M${i*50} 0v410`} stroke={cream} opacity=".14" strokeWidth="12"/>)}
    <rect y="376" width="800" height="224" fill={land}/>
    <path d="M0 375H800" stroke={shade(land,-.2)} strokeWidth="17"/>
    {repeat(10,i=><path d={`M${i*90} 385l${i*34-160} 220`} stroke={ink} opacity=".14" strokeWidth="4"/>)}
    <ellipse cx="390" cy="496" rx="342" ry="74" stroke={cream} strokeWidth="8" fill={shade(land,-.15)} opacity=".6"/>
  </>
  return <>
    {night?repeat(52,i=><path d={spark} transform={`translate(${noise(i,seed)*800} ${noise(i)*320}) scale(${.13+noise(i,9)*.44})`} fill={cream}/>):
      repeat(4,i=><Prop item={{kind:'cloud',x:50+i*222,y:50+noise(i,seed)*135,w:100+noise(i)*100,h:36+noise(i)*64,color:shade(sky,.69)}}/>)}
    {!s.objects.some(o=>o.kind==='moon'||o.kind==='sun')&&
      <Prop item={{kind:night?'moon':'sun',x:100+noise(9,seed)*580,y:s.light==='day'?96:165,w:118,h:118,color:night?'#fff4c3':'#ffe6a2'}}/>}
    <path d={`M0 291 Q160 ${90+noise(seed)*169} 393 298 T800 219 V600H0Z`} fill={distant}/>
    {['snow','mountains'].includes(s.place)&&repeat(5,i=><Prop item={{kind:'mountain',x:60+i*185,y:232,w:360,h:180+noise(i)*200,color:i%2?distant:shade(sky,-.15)}}/>)}
    <path d="M0 332 Q235 210 487 305 T800 274 V600H0Z" fill={shade(land,night?-.57:-.22)}/>
    {s.place==='street'?repeat(7,i=><Prop item={{kind:'house',x:i*136,y:297+noise(i,seed)*32,w:166,h:135+noise(i)*130,color:night?'#575575':'#c47758'}}/>):
      repeat(s.place==='forest'?22:12,i=>{
        const h=(s.place==='forest'?220:34)+noise(i,seed)*95
        return <Prop item={{kind:i%3?'pine':'tree',x:noise(i,4)*800,y:345-h/2,w:h*.65,h,color:shade(land,night?-.65:-.36)}}/>
      })}
    <path d="M0 334 Q180 357 460 338 T800 345 V600H0Z" fill={s.place==='snow'?'#f6f4e8':night?shade(land,-.54):land}/>
    {river?<><path d="M0 350 Q370 322 800 350V514Q394 404 0 444Z" fill={night?'#466582':'#53a6ad'}/>
      {repeat(52,i=><rect x={noise(i,8)*800} y={355+noise(i,4)*80} width={10+noise(i)*61} height={2+noise(i)*4} rx="3" fill={mist} opacity={.15+noise(i)*.53}/>)}</>:
      <path d="M510 339Q230 357 444 423Q644 486 317 600H805Q840 465 535 404Q315 363 552 339Z" fill={mist} opacity=".28"/>}
    {s.place!=='snow'&&repeat(85,i=><path transform={`translate(${noise(i,8)*800} ${(river?485:366)+noise(i,6)*(river?104:200)})`} d="M-4 -5L0 0L4 -8" strokeWidth="2.5" fill="none" stroke={i%2?mist:ink} opacity=".28"/>)}
    {s.place==='forest'&&<>
      <path d="M0 376 Q240 335 454 379T800 385V530Q564 488 385 522T0 503Z" fill="#edc48e" opacity=".82"/>
      {repeat(49,i=><ellipse cx={noise(i,11)*800} cy={376+noise(i,seed)*129} rx={2+noise(i,14)*9} ry="2.5" fill={i%2?cream:ink} opacity=".22"/>)}
      {[-1,1].map(d=><g key={d} transform={d===1?'translate(800) scale(-1 1)':''}>
        <path d="M0 -20H98Q39 204 89 346L123 380L0 376Z" fill="#634536"/>
        <path d="M30 349Q8 152 54 9M58 291Q31 194 81 25" stroke="#956342" strokeWidth="10" fill="none"/>
        {repeat(9,i=><g transform={`translate(${i*30} ${noise(i,seed)*100-i*12}) scale(1.95)`}><Leaves fill={i%2?'#376752':'#52844d'}/></g>)}
      </g>)}
    </>}
    {s.place==='snow'&&repeat(76,i=><circle cx={noise(i,9)*800} cy={noise(i)*580} r={2+noise(i,2)*4} fill="#fffdf6"/>)}
  </>
}

function Border({scene:s,seed}){
  const night=s.light==='night'
  if(s.place==='room'||s.place==='snow')return null
  return <>{repeat(24,i=>{
    const x=noise(i,seed)*800, edge=Math.abs(x-400)/400
    return <g transform={`translate(${x} ${625-edge**4*70}) rotate(${noise(i)*70-35}) scale(${.57+noise(i,4)})`}>
      <Leaves fill={night?'#213d46':i%2?'#21685e':'#397965'}/>
      {i%3===0&&<g transform="translate(4 -40) scale(.58)"><Flower fill={night?'#8e85a5':i%2?'#ee8356':'#ffd599'}/></g>}
    </g>
  })}</>
}

export function Vector({line}){
  const points=line.points.slice(0,32).map(([x,y])=>span(x,800)+','+span(y,600)).join(' ')
  return line.width?<polyline points={points} stroke={color(line.color)} strokeWidth={span(line.width,24)} fill="none" strokeLinejoin="round" strokeLinecap="round"/>:
    <polygon points={points} fill={color(line.color)}/>
}

function StoryArt({plan,scene}){
  const id='art'+useId().replace(/[^a-zA-Z0-9]/g,'')
  const seed=[...plan.environment+scene.description].reduce((n,c)=>(n*31+c.charCodeAt(0))%9973,0)
  const sky=color(scene.sky)
  const actors=scene.actors.slice(0,6).map(a=>({...a}))
  // Separate overlapping silhouettes along the baseline, preserving left/right order.
  const row=[...actors].sort((a,b)=>a.x-b.x)
  for(let i=1;i<row.length;i++){
    const a=row[i-1],b=row[i]
    if(Math.abs(a.y-b.y)>96)continue
    const gap=Math.min(274,770/row.length)
    if(b.x-a.x<gap){
      const mid=Math.max(150+gap/2,Math.min(650-gap/2,(a.x+b.x)/2))
      a.x=mid-gap/2
      b.x=mid+gap/2
    }
  }
  const actor=actors[0]
  const objects=scene.objects.slice(0,24).map(o=>{
    // Reserve clear sky for flying objects and connect carried props to the hand.
    if(o.kind==='finish'){
      // Normalize a tiny marker into a readable banner anchored at the same ground point.
      const h=Math.max(268,o.h),w=Math.max(280,o.w)
      return {...o,h,w,x:Math.min(800-w/2,Math.max(w/2,o.x)),y:Math.max(h/2,o.y-(h-o.h)/2)}
    }
    if(o.kind==='bridge'&&scene.place==='river')return {...o,y:365}
    if(o.kind==='boat'&&['river','sea'].includes(scene.place))return {...o,y:Math.min(420,Math.max(357,o.y))}
    if(o.kind==='umbrella'&&actor&&Math.abs(actor.x-o.x)<160){
      return {...o,x:actor.x,y:actor.y-actor.height-20,w:Math.max(o.w,actor.height*.86),h:Math.max(o.h,actor.height*.44)}
    }
    if(o.kind==='tree'&&o.h<235&&o.y>290)return {...o,y:o.y-o.h*.21,h:o.h*1.42,w:o.w*1.45}
    if(o.kind==='kite'&&o.y>265)return {...o,y:145+noise(seed)*54}
    if(o.kind==='lantern'&&actor&&Math.abs(o.x-actor.x)<155&&o.y>actor.y-actor.height*.65){
      const dir=actor.face==='left'?-1:1,scale=actor.height/300
      return {...o,x:actor.x+dir*scale*(actor.pose==='walk'?80:64),y:actor.y-scale*99+o.h*.4}
    }
    return o
  })
  // Carry forward a recurring prop when the description explicitly names it again.
  const carried=actor&&plan.scenes.filter(p=>p.page<scene.page).flatMap(p=>p.objects)
    .find(o=>['kite','book','ball','heart','flower','cup'].includes(o.kind)&&
      new RegExp('\\b'+o.kind+'\\b','i').test(scene.description)&&!objects.some(item=>item.kind===o.kind))
  const kite=objects.find(o=>o.kind==='kite')
  return <svg role="img" aria-label={scene.description} viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id={id+'canvas'}><rect width="800" height="600"/></clipPath>
      <linearGradient id={id+'sky'} x2="0%" y2="100%">
        <stop stopColor={sky}/><stop offset=".68" stopColor={scene.light==='night'?'#9f7590':scene.light==='day'?'#fff1ca':'#ffbd88'}/>
      </linearGradient>
      <pattern id={id+'paper'} width="105" height="97" patternUnits="userSpaceOnUse">
        {repeat(132,i=><ellipse cx={noise(i,seed)*105} cy={noise(i,7)*97} rx={.65+noise(i)*1.4} ry=".85" fill={i%3?cream:ink} opacity=".14"/>)}
      </pattern>
    </defs>
    <g clipPath={`url(#${id}canvas)`}>
    <rect width="800" height="600" fill={`url(#${id}sky)`}/>
    <Landscape scene={scene} seed={seed}/>
    {objects.map((o,i)=>!['lantern','key','note'].includes(o.kind)&&<Prop item={o} key={i}/>)}
    {scene.paths.slice(0,12).map((p,i)=><Vector key={i} line={p}/>)}
    {kite&&actor&&<path d={`M${actor.x+(actor.face==='left'?-1:1)*actor.height*(actor.pose==='reach'?.37:.2)} ${actor.y-actor.height*(actor.pose==='reach'?.55:.32)} Q${kite.x} ${kite.y+130} ${kite.x} ${kite.y}`} fill="none" stroke={ink} strokeWidth="2.5" opacity=".78"/>}
    {carried&&<Prop item={{...carried,x:actor.x+(actor.face==='left'?1:-1)*actor.height*.29,y:actor.y-actor.height*.29,
      w:Math.min(carried.w,actor.height*.36),h:Math.min(carried.h,actor.height*.43)}}/>}
    {actors.map(a=><Cast actor={a} character={plan.cast.find(c=>c.name===a.name)} key={a.name}/>)}
    {objects.map((o,i)=>['lantern','key','note'].includes(o.kind)&&<Prop item={o} key={i}/>)}
    <Border scene={scene} seed={seed}/>
    <rect width="800" height="600" fill={`url(#${id}paper)`}/>
    </g>
  </svg>
}

export default React.memo(StoryArt)
