(()=>{
const D=DATA,E=Engine,$=i=>document.getElementById(i);
const HOWS=[["online","Online or in an app (card saved or typed in)"],["wallet","Online or in an app, via Apple / Google Pay"],["phone","In person: tap phone or watch"],["tap","In person: tap the physical card"],["chip","In person: insert or swipe"]];
const SHORT={online:"Online",wallet:"Online, Apple/Google Pay",phone:"Tap phone or watch",tap:"Tap physical card",chip:"Insert or swipe"};
const CURS=[["sgd","SGD"],["reg","MYR, IDR, THB or VND"],["fcy","Other foreign currency"]];
const PLAN=[["dining","phone"],["fast","phone"],["delivery","online"],["grocery","phone"],["shop","online"],["fashion","phone"],["ride","online"],["transit","phone"],["petrol","tap"],["other","tap"]];
const KEY="wc2";let cpm=1.5;const S={};
for(const c of D.cards)S[c.id]={own:!!c.own,used:{},opts:{}};
try{const v=JSON.parse(localStorage.getItem(KEY)||"null");if(v){cpm=v.cpm||cpm;for(const c of D.cards)if(v.s&&v.s[c.id])Object.assign(S[c.id],v.s[c.id])}}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({cpm,s:S}))}catch(e){}};
const fmt=n=>Math.round(n).toLocaleString("en-SG"),f2=n=>String(Math.round(n*100)/100),money=n=>"S$"+n.toFixed(2);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const owned=()=>D.cards.filter(c=>S[c.id].own);
const warn=n=>n?'<p class="warn">'+esc(n)+"</p>":"";
const opt=(arr,val)=>arr.map(([v,l])=>`<option value="${v}"${v===val?" selected":""}>${esc(l)}</option>`).join("");

$("ver").textContent=D.verified;
$("cat").innerHTML=Object.entries(D.cats).map(([k,l])=>`<option value="${k}">${esc(l)}</option>`).join("");
$("how").innerHTML=opt(HOWS,"phone");$("cur").innerHTML=opt(CURS,"sgd");$("cat").value="dining";$("cpm").value=cpm;

function renderPick(){
  const t={cat:$("cat").value,how:$("how").value,cur:$("cur").value},amt=+$("amt").value>0?+$("amt").value:100;
  const cs=owned();
  if(!cs.length){$("out").innerHTML="<section>Tick at least one card under My cards.</section>";return}
  const calc=(c,t)=>{const e=E.earn(c,t,S[c.id].opts,amt,S[c.id].used),fee=t.cur!=="sgd"?amt*(c.fcyFee==null?3.25:c.fcyFee)/100:0,val=e.miles*cpm/100;return{c,e,fee,val,net:val-fee}};
  const rows=cs.map(c=>calc(c,t)).sort((a,b)=>b.net-a.net||b.e.miles-a.e.miles);
  const top=rows[0];let h;
  if(!top.e.miles){h='<section class="best"><div class="name">No miles on this one</div><div class="mut">'+(E.EXCL.includes(t.cat)?"Banks generally exclude this category. Pay whichever way has no fee.":"None of your cards earns on this purchase at this amount.")+"</div></section>"}
  else{
    const ties=rows.slice(1).filter(x=>Math.abs(x.net-top.net)<.005).map(x=>x.c.name);
    h='<section class="best"><div class="mut">Use this card</div><div class="name">'+esc(top.c.name)+'</div><div class="big">'+fmt(top.e.miles)+' miles</div><div>'+f2(top.e.mpd)+" miles per dollar on S$"+f2(amt)+"</div>"
     +'<div class="mut">Worth about '+money(top.val)+" at "+f2(cpm)+"¢ a mile"+(top.fee?", minus "+money(top.fee)+" foreign currency fee"+(top.c.fcyFee==null?" (assumed 3.25%)":"")+" = "+money(top.net):"")+"</div>"
     +(ties.length?'<div class="mut">Ties with '+esc(ties.join(", "))+"</div>":"")+top.e.notes.map(warn).join("")+"</section>";
    if(rows.length>1)h+="<section><h2>Your other cards</h2>"+rows.slice(1).map(x=>'<div class="alt"><div>'+esc(x.c.name)+x.e.notes.map(warn).join("")+"</div><b>"+fmt(x.e.miles)+" mi · "+f2(x.e.mpd)+" mpd"+(x.fee?'<div class="mut">net '+money(x.net)+"</div>":"")+"</b></div>").join("")+"</section>";
    if(t.cat!=="transit"&&!E.EXCL.includes(t.cat)){
      let alt=null;
      for(const how of["online","phone"])if(how!==t.how)for(const c of cs){const r=calc(c,{...t,how});if(r.net>top.net+.005&&(!alt||r.net>alt.net))alt={...r,how}}
      if(alt)h+='<section><b>Could you pay '+(alt.how==="online"?"online":"by tapping your phone")+"?</b> "+esc(alt.c.name)+" would give "+fmt(alt.e.miles)+" miles.</section>"}
  }
  $("out").innerHTML=h;
}

$("plan-rows").innerHTML=PLAN.map(([c,h])=>`<div class="prow"><label for="p-${c}">${esc(D.cats[c])}</label><div class="row"><div><input type="number" id="p-${c}" min="0" inputmode="decimal" placeholder="S$ per month"></div><div><select id="ph-${c}" aria-label="How you pay for ${esc(D.cats[c])}">${opt(HOWS.map(([v])=>[v,SHORT[v]]),h)}</select></div></div></div>`).join("");
function renderPlan(){
  const rows=PLAN.map(([c])=>({cat:c,how:$("ph-"+c).value,amt:Math.max(0,+$("p-"+c).value||0)})),cs=owned();
  if(!cs.length){$("plan-out").innerHTML="<section>Tick at least one card under My cards.</section>";return}
  if(!rows.some(r=>r.amt>0)){$("plan-out").innerHTML='<section class="mut">Enter your usual monthly spend above to see the split.</section>';return}
  const p=E.plan(rows,cs,S),gain=p.miles-p.single.miles;
  let h='<section class="best"><div class="mut">Estimated miles per month</div><div class="big">'+fmt(p.miles)+' miles</div><div class="mut">About '+money(p.miles*cpm/100)+" at "+f2(cpm)+"¢ a mile."
    +(gain>=1&&p.single.c?" That is "+fmt(gain)+" more than putting everything on "+esc(p.single.c.name)+".":"")+"</div></section>";
  h+="<section><h2>What to use for what</h2>"+p.rows.map(r=>"<p style=\"margin:0 0 10px\"><b>"+esc(D.cats[r.row.cat])+"</b> · S$"+fmt(r.row.amt)+"<ul>"
    +r.alloc.map(a=>"<li>S$"+fmt(a.amt)+" on "+esc(a.c.name)+" ("+f2(a.rate)+" mpd)</li>").join("")
    +(r.unearned?"<li>S$"+fmt(r.unearned)+" earns nothing on your cards</li>":"")+"</ul></p>").join("")+"</section>";
  const tot=cs.filter(c=>p.totals[c.id]>0);
  if(tot.length)h+="<section><h2>Miles by card</h2>"+tot.map(c=>'<div class="alt"><div>'+esc(c.name)+"</div><b>"+fmt(p.totals[c.id])+" mi</b></div>").join("")+"</section>";
  h+='<p class="mut">Assumes SGD spend, counts bonus already used (My cards), and ignores S$5 rounding on some cards.</p>';
  $("plan-out").innerHTML=h;
}

function capsOf(c){const m={};for(const t of c.tiers||[])if(!m[t.capKey])m[t.capKey]={key:t.capKey,label:t.capLabel||"Bonus spend used this month",cap:t.cap};return Object.values(m)}
$("cards").innerHTML=D.cards.map(c=>{
  const s=S[c.id],meta=[c.fee===0?"No annual fee":c.fee?"Annual fee S$"+c.fee.toFixed(2):"",c.fcyFee?"FX fee "+c.fcyFee+"%":""].filter(Boolean).join(" · ");
  let o="";
  for(const k of capsOf(c))o+=`<label for="${c.id}-u-${k.key}">${esc(k.label)} (of S$${k.cap})</label><input type="number" min="0" inputmode="decimal" id="${c.id}-u-${k.key}" data-c="${c.id}" data-t="used" data-k="${k.key}" value="${s.used[k.key]||""}" placeholder="0">`;
  for(const x of c.opts||[])o+=x.type==="check"?`<label class="chk"><input type="checkbox" id="${c.id}-o-${x.id}" data-c="${c.id}" data-t="opt" data-k="${x.id}"${s.opts[x.id]?" checked":""}> ${esc(x.label)}</label>`
    :`<label for="${c.id}-o-${x.id}">${esc(x.label)}</label><select id="${c.id}-o-${x.id}" data-c="${c.id}" data-t="opt" data-k="${x.id}">${x.choices.map(v=>`<option${v===(s.opts[x.id]||c.defaultPick)?" selected":""}>${esc(v)}</option>`).join("")}</select>`;
  return `<div class="c"><label for="${c.id}-own"><input type="checkbox" id="${c.id}-own" data-c="${c.id}" data-t="own"${s.own?" checked":""}> ${esc(c.name)}</label>
  <div class="opts"><div class="mut">${esc([meta,c.info].filter(Boolean).join(" · "))}</div><div data-box="${c.id}"${s.own?"":" hidden"}>${o}</div></div></div>`}).join("");
$("cards").addEventListener("input",e=>{
  const el=e.target,d=el.dataset;if(!d.c)return;const s=S[d.c];
  if(d.t==="own"){s.own=el.checked;document.querySelector(`[data-box="${d.c}"]`).hidden=!el.checked}
  else if(d.t==="used")s.used[d.k]=Math.max(0,+el.value||0);
  else s.opts[d.k]=el.type==="checkbox"?el.checked:el.value;
  save();renderAll()});
$("cpm").addEventListener("input",()=>{cpm=Math.max(0,+$("cpm").value||0);save();renderAll()});

$("what").addEventListener("input",()=>{
  const txt=$("what").value,m=E.match(txt,D.merchants);
  if(m){$("cat").value=m.cat;if(m.how)$("how").value=m.how;$("matched").innerHTML='<span class="chip">Matched: '+esc(D.cats[m.cat])+"</span>"}
  else $("matched").innerHTML=txt.trim().length>2?'<span class="mut">No match. Pick a category below.</span>':"";
  renderPick()});
for(const i of["cat","how","cur","amt"])$(i).addEventListener("input",renderPick);
$("plan-rows").addEventListener("input",renderPlan);
function renderAll(){renderPick();renderPlan()}
function show(tab){for(const b of document.querySelectorAll("nav button"))b.setAttribute("aria-selected",String(b.dataset.tab===tab));for(const t of["pick","plan","mine"])$("tab-"+t).hidden=t!==tab}
document.querySelector("nav").addEventListener("click",e=>{if(e.target.dataset.tab)show(e.target.dataset.tab)});
renderAll();
})();
