// ==========================================================================================
// Author:      Feny Dai
// Create Date: 2026-07-18
// Description: One-page interactive brief over the full BTS table for September 2024. Every figure traces to a query in sql/analysis.sql.
//
// Revision History:
//   2026-07-18  Feny Dai  Initial creation.
// ==========================================================================================
import { useState } from "react";
import { computeVerdict } from "./verdict.js";
import { CARRIER_NAME, HUB_OF, DATA, MAP_NATION, MAP_STATES, MAP_POS, SLEEP, PAIRS, ROUTES_RAW, AIRPORT_CITY, AIRPORT_OT, DOWC, HUBGAP } from "./data.js";

const GITHUB_URL = "https://github.com/fenydai/flight-analytics";

const C = {
  blue:"#358E9D", navy:"#202D5C", ink:"#474343", sub:"#6E7A80",
  border:"#D5DEE1", green:"#1F7A46", red:"#B03A3A", panel:"#FFFFFF",
};
const SANS = "Lato, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const HEAD = "Montserrat, 'Helvetica Neue', Arial, sans-serif";

function Card({q,a,children}){
  return (
    <section className="op-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:8,
      padding:"14px 16px",minWidth:0,display:"flex",flexDirection:"column"}}>
      <h2 style={{margin:"0 0 4px",fontFamily:HEAD,fontSize:18,fontWeight:700,color:C.navy,lineHeight:1.3}}>{q}</h2>
      <p style={{margin:"0 0 8px",fontSize:15,lineHeight:1.5,color:C.ink}}>{a}</p>
      <div style={{flex:1}}>{children}</div>
    </section>
  );
}

/* ---------------- chart components (plain SVG, no chart library) ---------------- */
function HourSpark(){
  /* hourly on-time dots; hollow = thin overnight sample */
  const pts=DATA.hourly.filter(r=>r.ot!=null);
  const totF=DATA.hourly.reduce((a,r)=>a+r.f,0);
  const W=430,H=206,PL=48,PR=12;
  const lo=74,hi=101;
  const yTop=14,yBot=H-40;
  const x=h=>PL+10+(W-PL-PR-18)*h/23;
  const y=v=>yTop+(yBot-yTop)*(hi-v)/(hi-lo);
  const solid=pts.filter(r=>r.f>=totF*0.005);
  const best=solid.reduce((a,b2)=>b2.ot>a.ot?b2:a);
  const worst=solid.reduce((a,b2)=>b2.ot<a.ot?b2:a);
  const path=solid.map((r,i)=>(i?"L":"M")+x(r.h)+" "+y(r.ot)).join(" ");
  const hLabel=h=>h===0?"12a":h<12?h+"a":h===12?"12p":(h-12)+"p";
  const [hov,setHov]=useState(null);
  return (
    <div style={{position:"relative"}}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",display:"block"}}>
        {[75,80,85,90,95,100].map(v=>(
          <g key={v}>
            <line x1={PL} y1={y(v)} x2={W-PR} y2={y(v)} stroke={C.border} strokeWidth="0.75" strokeDasharray="2 5"/>
            <text x={PL-4} y={y(v)+3} textAnchor="end" style={{fontFamily:SANS,fontSize:12,fill:C.sub}}>{v}%</text>
          </g>))}
        {/* axes */}
        <line x1={PL} y1={yTop} x2={PL} y2={yBot} stroke={C.ink} strokeWidth="1" opacity="0.55"/>
        <line x1={PL} y1={yBot} x2={W-PR} y2={yBot} stroke={C.ink} strokeWidth="1" opacity="0.55"/>
        <text transform={`rotate(-90 12 ${(yTop+yBot)/2})`} x="12" y={(yTop+yBot)/2} textAnchor="middle"
          style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:C.ink}}>On-time arrivals (%)</text>
        <text x={(PL+W-PR)/2} y={H-6} textAnchor="middle"
          style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:C.ink}}>Scheduled departure hour</text>
        {[0,3,6,9,12,15,18,21,23].map(h=>(
          <g key={h}>
            <line x1={x(h)} y1={yBot} x2={x(h)} y2={yBot+4} stroke={C.ink} strokeWidth="1" opacity="0.55"/>
            <text x={x(h)} y={yBot+15} textAnchor="middle" style={{fontFamily:SANS,fontSize:12.5,fill:C.sub}}>{hLabel(h)}</text>
          </g>))}
        <path d={path} fill="none" stroke={C.blue} strokeWidth="2"/>
        {pts.map(r=>{
          const small=r.f<totF*0.005;
          const isBest=r.h===best.h, isWorst=r.h===worst.h;
          return <circle key={r.h} cx={x(r.h)} cy={y(r.ot)}
            r={small?2.5:(isBest||isWorst?5:4)}
            fill={small?"#fff":(isBest?C.green:isWorst?C.red:C.blue)}
            stroke={small?"#9AABB2":"#fff"} strokeWidth="1.3" style={{cursor:"pointer"}}
            onMouseEnter={()=>setHov(r)} onMouseLeave={()=>setHov(null)}/>;
        })}
        <text x={x(best.h)} y={y(best.ot)-10} textAnchor="middle"
          style={{fontFamily:SANS,fontSize:13,fontWeight:700,fill:C.green,paintOrder:"stroke",stroke:"#fff",strokeWidth:3}}>
          {hLabel(best.h)}, {best.ot}%</text>
        <text x={x(worst.h)} y={y(worst.ot)+18} textAnchor="middle"
          style={{fontFamily:SANS,fontSize:13,fontWeight:700,fill:C.red,paintOrder:"stroke",stroke:"#fff",strokeWidth:3}}>
          {hLabel(worst.h)}, {worst.ot}%</text>
      </svg>
      {hov && <div style={{position:"absolute",top:0,right:0,background:C.ink,color:"#fff",borderRadius:4,
        padding:"4px 8px",fontFamily:SANS,fontSize:13.5}}>{hLabel(hov.h)}, {hov.ot}% on time, {hov.f.toLocaleString()} flights{hov.f<totF*0.005?", small sample":""}</div>}
    </div>
  );
}

/* parse ROUTES_RAW into a lookup: "ORG-DST" -> {elapsed, carriers ranked by on-time} */
const ROUTE_DB={}, DESTS={};
ROUTES_RAW.split("\n").forEach(l=>{
  const [k,can,ot,arrN,sumArr,elapsed,cars]=l.split("|");
  const comp=[];
  if(cars) cars.split(",").forEach(p2=>{
    const [c,n,cot,cArrN,cSum]=p2.split(":");
    if(+cArrN>0) comp.push({code:c,n:+n,ot:+(100*cot/cArrN).toFixed(1),avg:+(cSum/cArrN).toFixed(1)});
  });
  comp.sort((a2,b2)=>b2.ot-a2.ot);
  ROUTE_DB[k]={elapsed:+elapsed,comp,flights:comp.reduce((a2,c2)=>a2+c2.n,0)};
  const [o2,d2]=k.split("-");
  (DESTS[o2]=DESTS[o2]||[]).push(d2);
});
const ORIGINS=Object.keys(DESTS).sort();

const cityOf=c=>AIRPORT_CITY[c]||"";

const byCity=(a,b)=>cityOf(a).localeCompare(cityOf(b));
const ALL_AIRPORTS=[...new Set([...ORIGINS,...Object.keys(ROUTE_DB).map(k=>k.split("-")[1])])].sort();
Object.keys(DESTS).forEach(o2=>DESTS[o2].sort((a2,b2)=>ROUTE_DB[o2+"-"+b2].flights-ROUTE_DB[o2+"-"+a2].flights));

const atOwnHub=(code,airport)=>(HUB_OF[code]||[]).includes(airport);

function RoutePicker(){
  const [from,setFrom]=useState("ORD");
  const [to,setTo]=useState("LAX");
  const dests=DESTS[from]||[];
  const key=from+"-"+to;
  const rFull=ROUTE_DB[key];
  // carriers with 10+ flights are the comparison; if none qualify, show all with a caveat
  const strong=rFull?rFull.comp.filter(c2=>c2.n>=10):[];
  const smallSample=rFull&&strong.length===0;
  const comp=(smallSample?rFull.comp:strong).map(c2=>({...c2,name:CARRIER_NAME[c2.code]||c2.code}));
  const r={elapsed:rFull?rFull.elapsed:0, comp};
  const o=from;
  const airO=AIRPORT_OT[o]!=null?{ot:AIRPORT_OT[o]}:null;
  const nTot=r.comp.reduce((a2,c2)=>a2+c2.n,0)||1;
  const routeOt=+(r.comp.reduce((a2,c2)=>a2+c2.ot*c2.n,0)/nTot).toFixed(1);
  const max=Math.max(...r.comp.map(c2=>c2.ot),1);
  const Cap=({n,children})=>(
    <div style={{display:"flex",alignItems:"center",gap:6,margin:"11px 0 6px"}}>
      <span style={{width:15,height:15,borderRadius:"50%",background:C.blue,color:"#fff",fontSize:12.5,fontWeight:700,
        display:"inline-flex",alignItems:"center",justifyContent:"center"}}>{n}</span>
      <span style={{fontFamily:HEAD,fontSize:12.5,letterSpacing:"0.13em",textTransform:"uppercase",fontWeight:700,color:C.sub}}>{children}</span>
      <span style={{flex:1,borderTop:`1px solid ${C.border}`}}/>
    </div>);
  return (
    <div>
      <div style={{display:"flex",flexDirection:"column",gap:8}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
        <label style={{width:44,fontFamily:SANS,fontSize:13.5,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",color:C.sub}}>From</label>
        <select value={from} onChange={e=>{const nf=e.target.value; setFrom(nf);
            if(!(DESTS[nf]||[]).includes(to)) setTo((DESTS[nf]||[])[0]);}}
          style={{fontFamily:SANS,fontSize:14.5,fontWeight:700,padding:"5px 8px",borderRadius:4,
            border:`1px solid ${C.blue}`,color:C.blue,background:"#fff",cursor:"pointer"}}>
          {[...ALL_AIRPORTS].sort(byCity).map(k=>{
            const ok=!!DESTS[k];
            return <option key={k} value={k} disabled={!ok} style={ok?undefined:{color:"#B7C2C8"}}>{cityOf(k)} ({k}){ok?"":" (no departures)"}</option>;
          })}
        </select>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
        <label style={{width:44,fontFamily:SANS,fontSize:13.5,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",color:C.sub}}>To</label>
        <select value={to} onChange={e=>setTo(e.target.value)}
          style={{fontFamily:SANS,fontSize:14.5,fontWeight:700,padding:"5px 8px",borderRadius:4,
            border:`1px solid ${C.blue}`,color:C.blue,background:"#fff",cursor:"pointer"}}>
          <optgroup label={`Nonstop from ${from} (${dests.length})`}>
            {[...dests].sort(byCity).map(k=><option key={k} value={k}>{cityOf(k)} ({k})</option>)}
          </optgroup>
          <optgroup label="No nonstop service">
            {ALL_AIRPORTS.filter(k=>k!==from&&!dests.includes(k)).sort(byCity).map(k=>
              <option key={k} value={k} disabled style={{color:"#B7C2C8"}}>{cityOf(k)} ({k})</option>)}
          </optgroup>
        </select>
        <span style={{fontSize:14,color:C.sub}}>
          {dests.length} nonstop destinations from {from}{r.elapsed>0?`, gate-to-gate ≈ ${Math.floor(r.elapsed/60)} h ${r.elapsed%60} m`:""}
        </span>
        </div>
      </div>

      <Cap n="1">Where this route stands</Cap>
      {(()=>{
        const pts=[routeOt,85.1].concat(airO?[airO.ot]:[]);
        const lo2=Math.min(74,Math.floor(Math.min(...pts))-3), hi2=Math.max(95,Math.ceil(Math.max(...pts))+2);
        const x=v=>10+380*(v-lo2)/(hi2-lo2);
        const ticks=[]; for(let t=Math.ceil(lo2/5)*5; t<=hi2; t+=5) ticks.push(t);
        return (
          <svg viewBox="0 0 400 64" style={{width:"100%",height:"auto",display:"block"}}>
            <line x1="10" y1="26" x2="390" y2="26" stroke={C.border} strokeWidth="1.5"/>
            {ticks.map(v=>(
              <g key={v}><line x1={x(v)} y1="23" x2={x(v)} y2="29" stroke={C.border} strokeWidth="1"/>
              </g>))}
            {/* route label above the line, airport and US average below */}
            {(()=>{const rx=x(routeOt); const anchor=rx<70?"start":rx>330?"end":"middle";
              const tx=anchor==="start"?Math.max(6,rx-6):anchor==="end"?Math.min(394,rx+6):rx;
              return <>
            <line x1={rx} y1="14" x2={rx} y2="26" stroke={C.blue} strokeWidth="1"/>
            <circle cx={rx} cy="26" r="4.5" fill={C.blue} stroke="#fff" strokeWidth="1.2"/>
            <text x={tx} y="10" textAnchor={anchor}
              style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:C.blue}}>this route {routeOt}%</text>
              </>;})()}
            {airO && (()=>{const ax=x(airO.ot); const anchor=ax<120?"start":ax>280?"end":"middle";
              const tx=anchor==="start"?Math.max(6,ax-6):anchor==="end"?Math.min(394,ax+6):ax;
              return <>
              <line x1={ax} y1="26" x2={ax} y2="38" stroke={C.navy} strokeWidth="1"/>
              <circle cx={ax} cy="26" r="3.5" fill={C.navy}/>
              <text x={tx} y="47" textAnchor={anchor}
                style={{fontFamily:SANS,fontSize:12,fontWeight:700,fill:C.navy}}>{cityOf(o)} ({o}) ({airO.ot}% on-time)</text>
              </>;})()}
            <rect x={x(85.1)-3} y="23" width="6" height="6" transform={`rotate(45 ${x(85.1)} 26)`} fill="#9AABB2"/>
            <line x1={x(85.1)} y1="26" x2={x(85.1)} y2="52" stroke="#9AABB2" strokeWidth="1" strokeDasharray="2 3"/>
            <text x={x(85.1)} y="61" textAnchor="middle"
              style={{fontFamily:SANS,fontSize:12,fill:C.sub}}>US average 85.1%</text>
          </svg>
        );
      })()}

      <Cap n="2">The airlines on it</Cap>
      <div style={{display:"flex",gap:8,fontSize:12,letterSpacing:"0.1em",textTransform:"uppercase",color:C.sub,marginBottom:3}}>
        <span style={{width:118}}>airline</span>
        <span style={{flex:1}}>on-time arrivals</span>
        <span style={{width:44}}></span>
        <span style={{width:58}}>arrival</span>
        <span style={{width:82}}>flights/day</span>
      </div>
      {r.comp.map((c,i)=>{
        const home=atOwnHub(c.code,o);
        return (
          <div key={c.code} style={{display:"flex",alignItems:"center",gap:8,
            margin:i===0?"4px -8px":"5px 0",padding:i===0?"4px 8px":"0",borderRadius:6,
            background:i===0?"rgba(53,142,157,0.14)":"transparent"}}>
            <span title={c.name}
              style={{width:118,fontSize:14,fontWeight:700,color:C.ink,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
              {c.name}
            </span>
            <div style={{flex:1,height:13,background:i===0?"#FFFFFF":"#EAF1F2",borderRadius:3}}>
              <div style={{height:13,borderRadius:3,width:(100*c.ot/Math.max(100,max))+"%",
                background:i===0?C.navy:C.blue,opacity:i===0?1:0.55}}/>
            </div>
            <span style={{width:44,fontSize:14,fontVariantNumeric:"tabular-nums",color:i===0?C.navy:C.sub,fontWeight:i===0?700:400}}>
              {c.ot}%
            </span>
            <span style={{width:58,fontSize:12.5,fontVariantNumeric:"tabular-nums",color:C.sub}}>
              {c.avg>0?"+":""}{c.avg}m
            </span>
            <span style={{width:82,fontSize:12.5,fontVariantNumeric:"tabular-nums",color:C.sub}}>
              {(c.n/30).toFixed(1)}
            </span>
          </div>);
      })}

      <Cap n="3">The verdict</Cap>
      {(()=>{
        const v=computeVerdict(r.comp, o, atOwnHub);
        return (
          <div style={{padding:"8px 11px",background:"rgba(53,142,157,0.14)",
            borderRadius:6,fontSize:14,lineHeight:1.5,color:C.ink}}>
            {v.lead} {v.why}{v.hubNote}{smallSample&&<span style={{color:C.sub}}> Thin route: no carrier reaches 10 September flights, so treat these numbers as anecdote, not statistics.</span>}
          </div>
        );
      })()}
    </div>
  );
}

function EarlyLateRisk(){
  /* all 15 airlines ranked by average arrival; the chip is 1h+ late risk */
  const rows=[...DATA.carriers].sort((a,b)=>a.avg-b.avg);
  const m=Math.max(...rows.map(r=>Math.abs(r.avg)));
  const short=n=>n.replace(" Inc.","").replace(" Air Lines","").replace(" Airlines","").replace(" Airline","").replace(" Airways","");
  return (
    <div style={{margin:"2px 0 4px"}}>
      <div style={{display:"flex",gap:8,fontSize:12,letterSpacing:"0.1em",textTransform:"uppercase",color:C.sub,marginBottom:3}}>
        <span style={{width:140,letterSpacing:"0.02em"}}>Earliest to Latest</span>
        <span style={{flex:1,textAlign:"center"}}>avg arrival</span>
        <span style={{width:44}}></span>
        <span style={{width:44,textAlign:"center"}}>1h+ late</span>
        <span style={{width:48,textAlign:"right"}}>flights</span>
      </div>
      {rows.map(r=>{
        const late=r.avg>0, w=50*Math.abs(r.avg)/m;
        const chipBg=r.tail>=5?"rgba(176,58,58,0.14)":r.tail>=3.5?"rgba(190,130,40,0.16)":"rgba(31,122,70,0.12)";
        const chipFg=r.tail>=5?C.red:r.tail>=3.5?"#96660F":C.green;
        return (
          <div key={r.code} style={{display:"flex",alignItems:"center",gap:8,margin:"3.5px 0"}}
            title={`${r.name}: avg ${r.avg>0?"+":""}${r.avg} min, ${r.tail}% an hour+ late, ${r.f.toLocaleString()} flights`}>
            <span style={{width:140,fontSize:13.5,fontWeight:700,color:C.ink,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{short(r.name)}</span>
            <div style={{flex:1,position:"relative",height:11}}>
              <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:1,background:C.border}}/>
              <div style={{position:"absolute",top:1.5,bottom:1.5,borderRadius:3,
                left:late?"50%":`${50-w}%`,width:`${w}%`,
                background:late?C.red:C.green,opacity:0.85}}/>
            </div>
            <span style={{width:44,fontSize:13.5,fontVariantNumeric:"tabular-nums",fontWeight:700,color:late?C.red:C.green}}>
              {late?"+":""}{r.avg}m
            </span>
            <span style={{width:44,textAlign:"center",fontSize:13,fontVariantNumeric:"tabular-nums",fontWeight:700,
              color:chipFg,background:chipBg,borderRadius:3,padding:"1.5px 0"}}>{r.tail}%</span>
            <span style={{width:48,textAlign:"right",fontSize:12.5,fontVariantNumeric:"tabular-nums",color:C.sub}}>{Math.round(r.f/1000)}k</span>
          </div>);
      })}
    </div>
  );
}

const House=({x,y,fill})=>(
  /* house marker: roof, body, door */
  <g>
    <circle cx={x} cy={y} r="8.8" fill="#fff"/>
    <g transform={`translate(${x-7.9},${y-7.2}) scale(0.66)`}>
      <path d="M12 1.6 L1 12.4 H23 Z" fill={fill}/>
      <rect x="4.6" y="11.6" width="14.8" height="10.2" fill={fill}/>
      <rect x="9.9" y="15.2" width="4.2" height="6.6" rx="1" fill="#fff"/>
    </g>
  </g>);

function HubPenalty(){
  const [hov,setHov]=useState(null);
  /* dumbbell: on-time at own hubs vs everywhere else, biggest penalty first */
  const W=430,H=252,PL=76,PR=46;
  const lo=73,hi=93;
  const yTop=30,rowH=21;
  const x=v=>PL+(W-PL-PR)*(v-lo)/(hi-lo);
  const rows=HUBGAP;
  const yBot=yTop+rows.length*rowH;
  return (
    <div style={{position:"relative"}}>
    <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",display:"block"}}>
      {/* legend */}
      <House x={PL+5} y={12} fill={C.navy}/>
      <text x={PL+17} y="16" style={{fontFamily:SANS,fontSize:12.5,fill:C.ink}}>At its own hubs</text>
      <circle cx={PL+140} cy="12" r="4.5" fill={C.navy}/>
      <text x={PL+150} y="16" style={{fontFamily:SANS,fontSize:12.5,fill:C.ink}}>Everywhere else</text>
      <text x={W-PR+40} y="15" textAnchor="end" style={{fontFamily:SANS,fontSize:12.5,fill:C.sub}}>Gap</text>
      {[74,76,78,80,82,84,86,88,90,92].map(v=>(
        <g key={v}>
          <line x1={x(v)} y1={yTop-4} x2={x(v)} y2={yBot} stroke={C.border} strokeWidth="0.75" strokeDasharray="2 5"/>
          <text x={x(v)} y={yBot+13} textAnchor="middle" style={{fontFamily:SANS,fontSize:12,fill:C.sub}}>{v}%</text>
        </g>))}
      <line x1={PL} y1={yBot} x2={W-PR} y2={yBot} stroke={C.ink} strokeWidth="1" opacity="0.55"/>
      <text x={(PL+W-PR)/2} y={H-4} textAnchor="middle"
        style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:C.ink}}>On-time arrivals (%)</text>
      {rows.map((r,i)=>{
        const cy=yTop+i*rowH+10;
        const penalty=r.gap>1, home=r.gap<-1;
        return (
          <g key={r.code}>
            <text x={PL-6} y={cy+3.5} textAnchor="end" style={{fontFamily:SANS,fontSize:13,fontWeight:700,fill:C.ink}}>{r.name}</text>
            <line x1={x(r.hub)} y1={cy} x2={x(r.els)} y2={cy}
              stroke={C.blue} strokeWidth="2" opacity="0.6"/>
            <House x={x(r.hub)} y={cy} fill={C.navy}/>
            <circle cx={x(r.els)} cy={cy} r="4.5" fill={C.navy} stroke="#fff" strokeWidth="1.2"/>
            <text x={W-PR+40} y={cy+3.5} textAnchor="end"
              style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fontVariantNumeric:"tabular-nums",
                fill:C.ink}}>
              {r.gap>0?`−${r.gap}`:`+${Math.abs(r.gap)}`}
            </text>
            <rect x={PL-70} y={cy-10} width={W-PL-40+70} height={20} fill="transparent" style={{cursor:"pointer"}}
              onMouseEnter={()=>setHov(r)} onMouseLeave={()=>setHov(null)}/>
          </g>);
      })}
    </svg>
      {hov && <div style={{position:"absolute",top:0,right:0,background:C.ink,color:"#fff",borderRadius:4,
        padding:"4px 8px",fontFamily:SANS,fontSize:13.5}}>{hov.name}: {hov.hub}% at its own hubs, {hov.els}% everywhere else</div>}
    </div>
  );
}

const DAY_FULL={Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Sun:"Sunday"};
function DowCandles(){
  const [hov,setHov]=useState(null);
  /* one candle per weekday: whisker = range of daily late-share, tick = median */
  const W=430,H=222,PL=48,PR=14;
  const lo=7,hi=29, fLo=16400,fHi=21300;
  const y=v=>14+(H-58)*(hi-v)/(hi-lo);
  const x0=f=>PL+(W-PL-PR)*(f-fLo)/(fHi-fLo);
  const late=v=>+(100-v).toFixed(1);
  const placed=[...DOWC].sort((a2,b2)=>a2.avgF-b2.avgF)
    .map(r=>({...r,x:x0(r.avgF),lVals:r.vals.map(late),lMed:late(r.med),lLo:late(r.hi),lHi:late(r.lo)}));
  for(let i=1;i<placed.length;i++) if(placed[i].x-placed[i-1].x<19) placed[i].x=placed[i-1].x+19;
  const n=placed.length, mx=placed.reduce((a2,r)=>a2+r.avgF,0)/n, my=placed.reduce((a2,r)=>a2+r.lMed,0)/n;
  const b1=placed.reduce((a2,r)=>a2+(r.avgF-mx)*(r.lMed-my),0)/placed.reduce((a2,r)=>a2+(r.avgF-mx)**2,0);
  const b0=my-b1*mx;
  return (
    <div style={{position:"relative"}}>
    <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",display:"block"}}>
      {[10,15,20,25].map(v=>(
        <g key={v}>
          <line x1={PL} y1={y(v)} x2={W-PR} y2={y(v)} stroke={C.border} strokeWidth="0.75" strokeDasharray="2 5"/>
          <text x={PL-4} y={y(v)+3} textAnchor="end" style={{fontFamily:SANS,fontSize:12,fill:C.sub}}>{v}%</text>
        </g>))}
      {[17,18,19,20,21].map(k=>(
        <g key={k}>
          <line x1={x0(k*1000)} y1={y(lo)} x2={x0(k*1000)} y2={y(lo)+4} stroke={C.ink} strokeWidth="1" opacity="0.55"/>
          <text x={x0(k*1000)} y={y(lo)+15} textAnchor="middle" style={{fontFamily:SANS,fontSize:12.5,fill:C.sub}}>{k}k</text>
        </g>))}
      {/* axes */}
      <line x1={PL} y1={y(hi)} x2={PL} y2={y(lo)} stroke={C.ink} strokeWidth="1" opacity="0.55"/>
      <line x1={PL} y1={y(lo)} x2={W-PR} y2={y(lo)} stroke={C.ink} strokeWidth="1" opacity="0.55"/>
      <text transform={`rotate(-90 12 ${(y(hi)+y(lo))/2})`} x="12" y={(y(hi)+y(lo))/2} textAnchor="middle"
        style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:C.ink}}>Share of arrivals late (%)</text>
      <text x={(PL+W-PR)/2} y={H-6} textAnchor="middle"
        style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:C.ink}}>Average flights per day</text>
      <line x1={x0(16800)} y1={y(b0+b1*16800)} x2={x0(20900)} y2={y(b0+b1*20900)}
        stroke={C.ink} strokeWidth="1.5" opacity="0.55"/>
      <text x={PL+8} y="30" style={{fontFamily:SANS,fontSize:16,fontWeight:700,fill:C.navy}}>r = +0.88</text>
      {placed.map(r=>{
        const col=C.blue;
        return (
          <g key={r.day}>
            <line x1={r.x} y1={y(r.lLo)} x2={r.x} y2={y(r.lHi)} stroke={col} strokeWidth="2" opacity="0.75"/>
            <line x1={r.x-5} y1={y(r.lMed)} x2={r.x+5} y2={y(r.lMed)} stroke={col} strokeWidth="3" strokeLinecap="round"/>
            <text x={r.x} y={y(r.lHi)-7} textAnchor="middle"
              style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:col}}>{r.day.slice(0,2)}</text>
            <rect x={r.x-14} y={14} width={28} height={H-44} fill="transparent" style={{cursor:"pointer"}}
              onMouseEnter={()=>setHov(r)} onMouseLeave={()=>setHov(null)}/>
          </g>);
      })}
    </svg>
      {hov && <div style={{position:"absolute",top:0,right:0,background:C.ink,color:"#fff",borderRadius:4,
        padding:"4px 8px",fontFamily:SANS,fontSize:13.5}}>{DAY_FULL[hov.day]}: {Math.round(hov.avgF).toLocaleString()} flights per day, median {hov.lMed}% late, range {hov.lLo}% to {hov.lHi}%</div>}
    </div>
  );
}

function CancelDonut(){
  /* donut with hover; the center shows the hovered slice's exact share */
  const [hov,setHov]=useState(null);
  const entries=Object.entries(DATA.causes).sort((a,b)=>b[1]-a[1]); // largest share first; zero lands last
  const total=entries.reduce((a,[,n])=>a+n,0);
  const col={"Carrier":C.blue,"Weather":C.navy,"National Aviation System":"#2A7280","Security":"#9AABB2"};
  const shortName={"Carrier":"Carrier","Weather":"Weather","National Aviation System":"NAS","Security":"Security"};
  const slices=entries.filter(([,n])=>n>0);
  const CX=92,CY=92,R0=56,R1=84,GAP=0.035;
  const arc=(r0,r1,a0,a1)=>{
    const p=(r,a)=>[CX+r*Math.cos(a),CY+r*Math.sin(a)];
    const [x0,y0]=p(r1,a0),[x1,y1]=p(r1,a1),[x2,y2]=p(r0,a1),[x3,y3]=p(r0,a0);
    const big=(a1-a0)>Math.PI?1:0;
    return `M ${x0} ${y0} A ${r1} ${r1} 0 ${big} 1 ${x1} ${y1} L ${x2} ${y2} A ${r0} ${r0} 0 ${big} 0 ${x3} ${y3} Z`;
  };
  let angle=-Math.PI/2;
  const arcs=slices.map(([k,n],i)=>{
    const span=2*Math.PI*n/total;
    const a0=angle+GAP/2, a1=angle+span-GAP/2;
    angle+=span;
    return {k,n,i,a0,a1};
  });
  const active=hov!=null?slices[hov]:null;
  return (
    <div style={{display:"flex",flexWrap:"wrap",gap:"4px 20px",alignItems:"center"}}>
      <svg viewBox="0 0 184 184" style={{width:170,height:170,flexShrink:0}}>
        {arcs.map(s2=>{
          const isH=hov===s2.i;
          return <path key={s2.k} d={arc(R0,isH?R1+7:R1,s2.a0,s2.a1)} fill={col[s2.k]}
            opacity={hov==null||isH?1:0.3} style={{cursor:"pointer",transition:"opacity .15s ease"}}
            onMouseEnter={()=>setHov(s2.i)} onMouseLeave={()=>setHov(null)}/>;
        })}
        <text x={CX} y={CY-2} textAnchor="middle"
          style={{fontFamily:SANS,fontSize:21,fontWeight:700,fontVariantNumeric:"tabular-nums",
            fill:active?col[active[0]]:C.ink}}>
          {active?((100*active[1]/total).toFixed(1)+"%"):total.toLocaleString()}
        </text>
        <text x={CX} y={CY+15} textAnchor="middle" style={{fontFamily:SANS,fontSize:13,fill:C.sub}}>
          {active?`${shortName[active[0]]} (${active[1].toLocaleString()})`:"cancellations"}
        </text>
      </svg>
      <div style={{flex:"1 1 170px",display:"flex",flexDirection:"column",gap:5}}>
        {entries.map(([k,n])=>{
          const idx=slices.findIndex(([k2])=>k2===k);
          const zero=n===0, isH=hov!=null&&idx===hov;
          return (
            <div key={k} onMouseEnter={()=>!zero&&setHov(idx)} onMouseLeave={()=>setHov(null)}
              style={{display:"flex",alignItems:"baseline",gap:7,fontSize:14,cursor:zero?"default":"pointer",
                padding:"2px 6px",margin:"-2px -6px",borderRadius:4,
                background:isH?"rgba(53,142,157,0.10)":"transparent",
                opacity:hov!=null&&!isH?0.5:1,transition:"background .15s ease, opacity .15s ease"}}>
              <span style={{width:9,height:9,borderRadius:2,background:col[k],flexShrink:0,alignSelf:"center",opacity:zero?0.35:1}}/>
              <span style={{color:C.ink,fontWeight:700}}>{k}</span>
              <span style={{marginLeft:"auto",color:C.sub,fontVariantNumeric:"tabular-nums"}}>
                {n.toLocaleString()} ({(100*n/total).toFixed(1)}%)
              </span>
            </div>);
        })}
      </div>
    </div>
  );
}

function MapCard(){
  const [hov,setHov]=useState(null);
  const known=PAIRS.map((r,rank)=>{const [a,b]=r.k.split("-");return {...r,a,b,rank};})
    .filter(r=>MAP_POS[r.a]&&MAP_POS[r.b]);
  const max=known[0].n;
  const h=hov!=null?known.find(r=>r.k===hov):null;
  const lit=h?new Set([h.a,h.b]):null;
  const pts=new Set(); known.filter(r=>r.rank<6).forEach(r=>{pts.add(r.a);pts.add(r.b);});
  if(h){pts.add(h.a);pts.add(h.b);}
  return (
    <section className="op-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:8,
      padding:"14px 16px",marginBottom:12}}>
      <div style={{display:"flex",flexWrap:"wrap",gap:"4px 18px",alignItems:"baseline"}}>
        <h2 style={{margin:0,fontFamily:HEAD,fontSize:18,fontWeight:700,color:C.navy}}>Where is the network busiest?</h2>
        <span style={{fontSize:14,color:C.sub}}>Top 30 corridors, both directions combined.</span>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"6px 22px",alignItems:"stretch",marginTop:6}}>
        <div style={{flex:"3 1 360px",minWidth:300}}>
          <svg viewBox="0 0 660 410" style={{width:"100%",height:"auto",display:"block"}}>
            <path d={MAP_NATION} fill="#F4F8F8" stroke="#C3D3D6" strokeWidth="1"/>
            <path d={MAP_STATES} fill="none" stroke="#E3EDED" strokeWidth="0.75"/>
            {[...known].sort((a,b)=>(a.k===hov)-(b.k===hov)||b.rank-a.rank).map(r=>{
              const [x1,y1]=MAP_POS[r.a],[x2,y2]=MAP_POS[r.b];
              const dist=Math.hypot(x2-x1,y2-y1);
              const cx=(x1+x2)/2, cy=(y1+y2)/2-(dist*0.20+12);
              const lead=r.rank<6, top=r.rank===0, isH=hov===r.k, dim=hov&&!isH;
              const d=`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
              return (
                <g key={r.k}>
                  <path d={d} fill="none" strokeLinecap="round"
                    stroke={isH?C.red:(dim?"#9AABB2":(top?C.red:(lead?C.blue:"#9AABB2")))}
                    strokeWidth={isH?3:(lead?1.5+3*(r.n/max):0.9+1.1*(r.n/max))}
                    opacity={isH?0.95:(dim?(lead?0.14:0.05):(top?0.9:(lead?0.45:0.18)))}
                    style={{transition:"opacity .15s ease"}}/>
                  <path d={d} fill="none" stroke="transparent" strokeWidth="10" style={{cursor:"pointer"}}
                    onMouseEnter={()=>setHov(r.k)} onMouseLeave={()=>setHov(null)}/>
                </g>);
            })}
            {[...pts].map(c=>{const [x,y]=MAP_POS[c]; const isLit=!lit||lit.has(c);
              return (
                <g key={c} opacity={isLit?1:0.28} pointerEvents="none" style={{transition:"opacity .15s ease"}}>
                  <circle cx={x} cy={y} r="4" fill="#fff" stroke={lit&&isLit?C.red:C.ink} strokeWidth="1.4"/>
                  <text x={x} y={y-8} textAnchor="middle"
                    style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:lit&&isLit?C.red:C.ink,paintOrder:"stroke",stroke:"#fff",strokeWidth:3}}>{c}</text>
                </g>);})}
          </svg>
          <div style={{minHeight:18,fontSize:14,fontVariantNumeric:"tabular-nums",color:C.ink,marginTop:2}}>
            {h ? <><b style={{color:C.red}}>{cityOf(h.a)} ({h.a}) ↔ {cityOf(h.b)} ({h.b})</b>, {h.n.toLocaleString()} flights</>
               : <span style={{color:C.sub}}>The Los Angeles, CA (LAX) ↔ San Francisco, CA (SFO) corridor and the Honolulu, HI (HNL) ↔ Kahului, HI (OGG) shuttle top the nation.</span>}
          </div>
        </div>
        <div className="corridor-scroll" style={{flex:"2 1 230px",minWidth:210,maxHeight:374,
          overflowY:"auto",paddingRight:8,display:"flex",flexDirection:"column",gap:6,alignSelf:"center",
          scrollSnapType:"y proximity"}}>
          {known.map((r,i)=>(
            <div key={r.k} onMouseEnter={()=>setHov(r.k)} onMouseLeave={()=>setHov(null)}
              style={{cursor:"pointer",padding:"2px 6px",margin:"0 -6px",borderRadius:4,flexShrink:0,
                boxSizing:"border-box",height:32,scrollSnapAlign:"start",
                background:hov===r.k?"rgba(198,69,69,0.08)":"transparent",transition:"background .15s ease"}}>
              <div style={{display:"flex",alignItems:"baseline",gap:7,fontSize:14,fontVariantNumeric:"tabular-nums",marginBottom:2}}>
                <span style={{width:22,fontSize:14,fontVariantNumeric:"tabular-nums",color:"#B0BEC4"}}>{i+1}</span>
                <span style={{fontWeight:700,color:i===0?C.red:C.ink}}>{r.a} ↔ {r.b}</span>
                <span style={{marginLeft:"auto",color:C.sub}}>{r.n.toLocaleString()}</span>
              </div>
              <div style={{height:4,marginLeft:27,background:"#EAF1F2",borderRadius:2}}>
                <div style={{height:4,width:(100*r.n/max)+"%",background:i===0?C.red:C.blue,borderRadius:2}}/>
              </div>
            </div>))}
        </div>
      </div>
    </section>
  );
}

function NightSleepCard(){
  /* each tail's last landing of the day is where it sleeps */
  const [hov,setHov]=useState(null);
  const max=SLEEP[0].n;
  const NAME2={UA:"United",AA:"American",DL:"Delta",WN:"Southwest",B6:"JetBlue",AS:"Alaska",NK:"Spirit"};
  const h=hov!=null?SLEEP.find(r=>r.code===hov):null;
  return (
    <section style={{background:"linear-gradient(180deg,#141E3C 0%,#0E1630 100%)",
      margin:"16px calc(-1*clamp(12px,3vw,36px)) 0",
      padding:"18px clamp(12px,3vw,36px) 14px",color:"#E8EEFB"}}>
      <div style={{display:"flex",flexWrap:"wrap",gap:"4px 18px",alignItems:"baseline"}}>
        <h2 style={{margin:0,fontFamily:HEAD,fontSize:18,fontWeight:700,color:"#fff"}}>…and at 2 a.m., where does the fleet sleep?</h2>
        <span style={{fontSize:14,color:"#93A3C8"}}>Each aircraft's last landing of the day.</span>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"6px 22px",alignItems:"stretch",marginTop:6}}>
        <div style={{flex:"3 1 360px",minWidth:300}}>
          <svg viewBox="0 0 660 410" style={{width:"100%",height:"auto",display:"block"}}>
            <defs><filter id="lampGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="3"/></filter></defs>
            <path d={MAP_NATION} fill="#1B2750" stroke="#31427A" strokeWidth="1"/>
            <path d={MAP_STATES} fill="none" stroke="rgba(160,180,230,0.10)" strokeWidth="0.75"/>
            {SLEEP.map(r=>{
              if(!MAP_POS[r.code]) return null;
              const [x,y]=MAP_POS[r.code];
              const rr=1.25*Math.sqrt(r.n);
              const dim=hov&&hov!==r.code;
              return (
                <g key={r.code} opacity={dim?0.3:1} style={{transition:"opacity .15s ease",cursor:"pointer"}}
                  onMouseEnter={()=>setHov(r.code)} onMouseLeave={()=>setHov(null)}>
                  <circle cx={x} cy={y} r={rr+2.5} fill="#F5C044" opacity="0.35" filter="url(#lampGlow)"/>
                  <circle cx={x} cy={y} r={rr} fill="#F5C044" opacity="0.9" stroke="#141E3C" strokeWidth="1"/>
                  {r.n>=90 &&
                    <text x={x} y={y-rr-4} textAnchor="middle"
                      style={{fontFamily:SANS,fontSize:12.5,fontWeight:700,fill:"#EAF0FF",
                        paintOrder:"stroke",stroke:"#141E3C",strokeWidth:3}}>{r.code}</text>}
                </g>);
            })}
          </svg>
          <div style={{minHeight:18,fontSize:14,fontVariantNumeric:"tabular-nums",marginTop:2}}>
            {h ? <><b style={{color:"#F5C044"}}>{cityOf(h.code)} ({h.code})</b> averages {h.n} aircraft a night; top tenant {NAME2[h.top]||h.top} ({h.topN})</>
               : <span style={{color:"#93A3C8"}}>5,630 aircraft spend the night at 292 airports. Chicago O'Hare (ORD) has the most, followed closely by Atlanta (ATL) and Boston (BOS).</span>}
          </div>
        </div>
        <div style={{flex:"2 1 230px",minWidth:210,display:"flex",flexDirection:"column",gap:6}}>
          <div style={{display:"flex",alignItems:"baseline",gap:7,padding:"0 6px",margin:"0 -6px",
            fontSize:12,letterSpacing:"0.08em",textTransform:"uppercase",color:"#6E7FA8"}}>
            <span style={{width:22}}></span>
            <span style={{width:46}}>city</span>
            <span style={{width:88,whiteSpace:"nowrap"}}>avg/night</span>
            <span>top tenant (#)</span>
          </div>
          <div className="night-scroll" style={{maxHeight:275,overflowY:"auto",paddingRight:8,
            display:"flex",flexDirection:"column",gap:5,scrollSnapType:"y proximity"}}>
          {SLEEP.map((r,i)=>(
            <div key={r.code} onMouseEnter={()=>setHov(r.code)} onMouseLeave={()=>setHov(null)}
              style={{cursor:"pointer",display:"flex",alignItems:"baseline",gap:7,
                padding:"2px 6px",margin:"0 -6px",borderRadius:4,flexShrink:0,
                boxSizing:"border-box",height:30,scrollSnapAlign:"start",
                background:hov===r.code?"rgba(245,192,68,0.12)":"transparent",transition:"background .15s ease",
                fontSize:14,fontVariantNumeric:"tabular-nums"}}>
              <span style={{width:22,color:"#6E7FA8"}}>{i+1}</span>
              <span style={{width:46,fontWeight:700,color:i===0?"#F5C044":"#E8EEFB"}}>{r.code}</span>
              <span style={{width:88,color:"#93A3C8"}}>{r.n}</span>
              <span style={{color:"#93A3C8"}}>{NAME2[r.top]||r.top} ({r.topN})</span>
            </div>))}
          </div>
          

        </div>
      </div>
    </section>
  );
}

export default function FlightsOnePager(){
  return (
    <div style={{minHeight:"100vh",background:"#FBFDFD",color:C.ink,fontFamily:SANS,padding:"0 clamp(12px,3vw,36px) 0"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Montserrat:wght@500;600;700&display=swap');
        /* map full width, then a 2-column grid; single column on phones */
        .op-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; }
        @media (max-width:700px){ .op-grid { grid-template-columns:1fr; } }
        .corridor-scroll { scrollbar-width: thin; scrollbar-color: #C9D6DA transparent; }
        .corridor-scroll::-webkit-scrollbar { width: 6px; }
        .corridor-scroll::-webkit-scrollbar-track { background: transparent; }
        .corridor-scroll::-webkit-scrollbar-thumb { background: #C9D6DA; border-radius: 3px; }
        .corridor-scroll::-webkit-scrollbar-thumb:hover { background: #9AABB2; }
        .night-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.28) transparent; }
        .night-scroll::-webkit-scrollbar { width: 6px; }
        .night-scroll::-webkit-scrollbar-track { background: transparent; }
        .night-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.28); border-radius: 3px; }
        .night-scroll::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.45); }
        .op-card { transition: transform .15s ease, box-shadow .15s ease; }
        .op-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(32,45,92,0.10); }
        @media (prefers-reduced-motion: reduce){ .op-card{transition:none !important;} }
      `}</style>

      {/* header */}
      <header style={{margin:"0 calc(-1*clamp(12px,3vw,36px)) 14px",padding:"16px clamp(12px,3vw,36px) 14px",
        background:`linear-gradient(90deg,${C.navy} 0%, #2A4368 55%, ${C.blue} 100%)`,color:"#fff"}}>
        <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"6px 22px"}}>
          <h1 style={{margin:0,fontFamily:HEAD,fontSize:"clamp(23px,3vw,31px)",fontWeight:700,letterSpacing:"-0.01em"}}>
            What 582,622 Flights Reveal About Flying Smarter
          </h1>
          <span style={{fontSize:14.5,opacity:0.85}}>
            Every US domestic flight, September 2024 (BTS) analyzed in SQL.
          </span>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer"
            style={{marginLeft:"auto",fontSize:14,fontWeight:700,color:"#fff",textDecoration:"none",
              border:"1.5px solid rgba(255,255,255,0.65)",borderRadius:5,padding:"4px 11px",whiteSpace:"nowrap"}}>
            All SQL &amp; source on GitHub ↗
          </a>
        </div>
        <div style={{marginTop:8,fontSize:15,fontVariantNumeric:"tabular-nums"}}>
          5,537 routes, 15 carriers, 340 airports
        </div>
      </header>

      <MapCard/>

      <div className="op-grid">
        <Card q="What causes flights to be canceled?"
          a={<>Weather caused 73.7% of all flight cancellations. Airline-related issues were the second most common cause. Out of 582,622 flights, none were canceled because of security issues.</>}>
          <CancelDonut/>
        </Card>

        <Card q="Do delays follow crowding?"
          a={<>More crowding, more delay (r = +0.88). Each candle is one weekday's September days, measured as the share of late arrivals. Quiet days are tight and low: Tuesday's worst day (12.0% late) beat Friday's typical day (16.9%). Crowded days run higher and wilder: Friday spans 12.5% to 26.5%. Congestion sets the floor.</>}>
          <DowCandles/>
        </Card>

        <Card q="What time of day are delays most common?"
          a={<>Morning flights are usually the most reliable. On-time arrivals are highest for 5 a.m. departures at 94.0%. They gradually drop throughout the day, reaching 78.0% by 8 p.m. Evening flights stay near 78% on time. Delays build up during the day because a late aircraft can also delay its next flight. Overnight, airlines have time to reset their schedules. Hollow dots show overnight hours with fewer flights.</>}>
          <HourSpark/>
        </Card>

        <Card q="Do airlines perform better at their home airports?"
          a={<>You might expect them to because they have more gates, staff, and backup aircraft. But the data shows the opposite. One late arriving flight can delay many connecting flights. Spirit performs 5.3 points worse at its main airports, American 3.3 points worse, and Southwest 3.2 points worse. At Charlotte (CLT), other airlines perform 4 points better than American on the same runways. Hawaiian and Frontier perform better at home because their schedules have fewer large groups of connecting flights.</>}>
          <HubPenalty/>
        </Card>

        <Card q="Who is quietly early, and who is reliably late?"
          a={<>All 15 airlines are ranked from earliest to latest. The bar shows the typical arrival time. The label shows the percentage of flights that arrive more than one hour late. The flights column shows how many flights are included. Spirit arrives about 1 minute late on average, but 5.9% of its flights are more than one hour late. Republic often arrives early and stays consistent across 25,000 flights.</>}>
          <EarlyLateRisk/>
        </Card>

        <Card q="On your route, which airline should you actually book, and why?"
          a={<>Pick a route. Every airline flying it is compared on punctuality, typical arrival, and daily frequency. Carriers under 10 monthly flights are excluded.</>}>
          <RoutePicker/>
        </Card>
      </div>

      <NightSleepCard/>

      <footer style={{margin:"0 calc(-1*clamp(12px,3vw,36px))",padding:"12px clamp(12px,3vw,36px) 18px",
        background:"#FFFFFF",borderTop:`1px solid ${C.border}`,
        display:"flex",justifyContent:"flex-start",alignItems:"center",gap:14,
        fontSize:13,color:C.sub}}>
        <span>July 2026</span>
        <span style={{width:1,height:13,background:C.border}}/>
        <a href="https://www.linkedin.com/in/fenygdai/" target="_blank" rel="noreferrer" style={{color:C.blue,textDecoration:"none"}}>Feny Dai</a>
      </footer>

    </div>
  );
}
