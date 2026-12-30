// Pure logic, no DOM. Used by app.js in the browser and tests/test.js in Node.
const Engine=(()=>{
const inList=(s,v)=>!s||s.split(" ").includes(v);
const has=(s,v)=>!!s&&s.split(" ").includes(v);
const EXCL=["topup","gov","insure","edu","util","hosp"];
const norm=t=>t.cat==="transit"?{...t,how:t.how==="tap"?"tap":"phone",cur:"sgd"}:t;
const pickOpt=(tr,key,o)=>{const m=tr[key+"Opt"];if(m)for(const k in m)if(o[k])return m[k];return tr[key]};
function baseRate(card,cur){const b=card.base;return cur==="reg"?(b.reg??b.fcy??b.sgd):cur==="fcy"?(b.fcy??b.sgd):b.sgd}
function findTier(card,t,o,used){
  let best=null,blocked=false,needMin=false;
  for(const tr of card.tiers||[]){
    const cs=tr.pick?card.groups[o.pick||card.defaultPick]:tr.cats;
    if(!inList(cs,t.cat))continue;
    if(tr.notCats&&has(tr.notCats,t.cat))continue;
    if(!inList(tr.how,t.how)||!inList(tr.cur,t.cur))continue;
    if(tr.min&&!o.min){needMin=true;continue}
    const rate=pickOpt(tr,"rate",o),cap=pickOpt(tr,"cap",o),room=cap-(used[tr.capKey]||0);
    if(room<=0.005){blocked=true;continue}
    if(!best||rate>best.rate)best={rate,room,key:tr.capKey}
  }
  return{best,blocked,needMin}
}
// Miles for one purchase. o = card options, used = bonus spend already used this month by cap key.
function earn(card,t0,o,amt,used0){
  const t=norm(t0),used={...(used0||{})},notes=[];
  const out=(miles,bonus)=>({miles,mpd:amt?miles/amt:0,notes,used,bonus});
  if(EXCL.includes(t.cat)){notes.push("Banks leave this out of miles.");return out(0,0)}
  if(has(card.noCats,t.cat)){notes.push("This card earns no miles on bus/MRT.");return out(0,0)}
  const eff=card.block?Math.floor(amt/card.block)*card.block:amt;
  if(eff!==amt)notes.push(`Earns in S$${card.block} blocks, so S$${eff} counts.`);
  let left=eff,miles=0,bonus=0,blocked=false,needMin=false;
  for(let i=0;i<6&&left>0.005;i++){
    const r=findTier(card,t,o||{},used);
    needMin=needMin||r.needMin;blocked=blocked||r.blocked;
    if(!r.best)break;
    const chunk=Math.min(left,r.best.room);
    miles+=chunk*r.best.rate;bonus+=chunk;used[r.best.key]=(used[r.best.key]||0)+chunk;left-=chunk;
  }
  miles+=Math.max(left,0)*baseRate(card,t.cur);
  if(bonus===0){
    if(needMin&&card.minNote)notes.push(card.minNote);
    else if(blocked)notes.push("Bonus cap used up this month.");
    else if(card.howNotes&&card.howNotes[t.how])notes.push(card.howNotes[t.how]);
  }else if(left>0.005)notes.push(`Bonus cap runs out after S$${Math.round(bonus)}; the rest earns the base rate.`);
  if(card.catNotes&&card.catNotes[t.cat])notes.push(card.catNotes[t.cat]);
  return out(miles,bonus);
}
// Split a month of spend across cards, filling each bonus cap with the best rate first.
function plan(rows,cards,S){
  const used={},totals={};
  for(const c of cards){used[c.id]={...(S[c.id].used||{})};totals[c.id]=0}
  const out=[];
  for(const row of rows.filter(r=>r.amt>0).sort((a,b)=>b.amt-a.amt)){
    const t=norm({cat:row.cat,how:row.how,cur:"sgd"});let left=row.amt;const alloc=[];
    const others=rows.filter(r=>r!==row&&r.amt>0).map(r=>norm({cat:r.cat,how:r.how,cur:"sgd"}));
    // How many of the other purchases a card's bonus could also serve; on a tie, spend the least flexible card's cap first.
    const flex=c=>others.filter(o=>!EXCL.includes(o.cat)&&!has(c.noCats,o.cat)&&findTier(c,o,S[c.id].opts||{},used[c.id]).best).length;
    for(let i=0;i<40&&left>0.005;i++){
      let p=null;
      for(const c of cards){
        let rate=0,room=Infinity,key=null;
        if(!EXCL.includes(t.cat)&&!has(c.noCats,t.cat)){
          const r=findTier(c,t,S[c.id].opts||{},used[c.id]);
          if(r.best){rate=r.best.rate;room=r.best.room;key=r.best.key}else rate=baseRate(c,"sgd");
        }
        const cand={c,rate,room,key,flex:key?flex(c):0};
        const tie=p&&Math.abs(rate-p.rate)<=1e-9;
        if(!p||rate>p.rate+1e-9||(tie&&(room===Infinity&&p.room!==Infinity||room===p.room&&cand.flex<p.flex||room!==Infinity&&p.room!==Infinity&&cand.flex<p.flex)))p=cand;
      }
      if(!p||p.rate===0)break;
      const chunk=Math.min(left,p.room);
      if(p.key)used[p.c.id][p.key]=(used[p.c.id][p.key]||0)+chunk;
      totals[p.c.id]+=chunk*p.rate;left-=chunk;
      const last=alloc[alloc.length-1];
      if(last&&last.c===p.c&&last.rate===p.rate)last.amt+=chunk;else alloc.push({c:p.c,amt:chunk,rate:p.rate});
    }
    out.push({row,alloc,unearned:left>0.005?left:0});
  }
  let single={c:null,miles:-1};
  for(const c of cards){
    let u={...(S[c.id].used||{})},m=0;
    for(const row of rows)if(row.amt>0){const e=earn(c,{cat:row.cat,how:row.how,cur:"sgd"},S[c.id].opts||{},row.amt,u);m+=e.miles;u=e.used}
    if(m>single.miles)single={c,miles:m};
  }
  return{rows:out,totals,miles:Object.values(totals).reduce((a,b)=>a+b,0),single};
}
function lev(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
// Free text to a category. Exact words first, then near-misses (one or two letters off) for longer names.
function match(text,M){
  const q=" "+text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/['’]/g,"").replace(/[^a-z0-9.+&-]+/g," ").trim()+" ";
  const toks=q.trim().split(" ").filter(Boolean);let best=null;
  for(const[names,cat,how]of M)for(const n of names){
    let score=0;
    if(q.includes(" "+n+" "))score=100+n.length;
    else if(!n.includes(" ")&&n.length>=5)for(const k of toks)if(k.length>=4&&lev(k,n)<=(n.length>=8?2:1)){score=50+n.length;break}
    if(score&&(!best||score>best.score))best={score,cat,how};
  }
  return best;
}
return{earn,plan,match,findTier,baseRate,EXCL};
})();
if(typeof module!=="undefined")module.exports=Engine;
