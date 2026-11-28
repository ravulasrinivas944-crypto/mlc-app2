const {useState,useEffect,useRef,useMemo}=React; const html=htm.bind(React.createElement);
const ASSET_BASE=window.MLC_ASSET_BASE||'';
const ADMIN_EMAIL='ravulasrinivas994@gmail.com';
const ACTIVITY_LABELS={status_change:'Changed status',sign_in:'Signed in',member_add:'Added member(s)',member_edit:'Edited member',member_delete:'Deleted member',contact_call:'Call clicked',contact_sms:'SMS clicked',contact_whatsapp:'WhatsApp clicked'};

/* ============ DATA MODEL: {id, ward:'1'..'48'|'mixed', name, relType, relName, house, street, phone, village, age?, sample?} ============ */
const WARDS=Array.from({length:48},(_,i)=>String(i+1));
const LBL=w=>w==='mixed'?'Mixed Data':'Ward '+w;
const RELS={F:'Father',H:'Husband',M:'Mother',W:'Wife',O:'Other'};
/* Records: [ward, name, relType, relName, house, street, phone, village, age, reviewNote]. Ward 'mixed' = Mixed Data. Edit this list to update data. */
const sb=supabase.createClient(SUPA_URL,SUPA_KEY);
/* Voter status: 'registered' | 'not_registered' | '' (unknown). Needs supabase/voter-status.sql. */
const STATUS={not_registered:{label:'Not registered',icon:'⚠️'},registered:{label:'Registered',icon:'✅'}};
const normStatus=s=>{s=String(s||'').toLowerCase().replace(/[^a-z]/g,'');return /^(not|un|non)/.test(s)?'not_registered':/regist/.test(s)?'registered':''};
const fromRow=r=>({id:r.id,ward:r.ward,name:r.name,relType:r.rel_type||'',relName:r.rel_name||'',house:r.house||'',street:r.street||'',phone:r.phone||'',village:r.village||'',age:r.age||'',review:r.review||'',status:r.status||'',statusCol:'status' in r,psNo:r.ps_no||'',psName:r.ps_name||'',serial:r.serial_no||'',psCol:'ps_no' in r});
/* status is only sent once the column exists (or a status is being set), so saving still works before the SQL is run */
const toRow=m=>({ward:m.ward,name:m.name,rel_type:m.relType||'',rel_name:m.relName||'',house:m.house||'',street:m.street||'',phone:m.phone||'',village:m.village||'',age:m.age||'',review:m.review||'',...((m.status||m.statusCol)?{status:m.status||''}:{}),...((m.psCol||m.psNo||m.psName||m.serial)?{ps_no:m.psNo||'',ps_name:m.psName||'',serial_no:m.serial||''}:{})});
const idb=(()=>{const open=()=>new Promise((res,rej)=>{const r=indexedDB.open('mlc',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
 return{get:async k=>{try{const d=await open();return await new Promise(res=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})}catch(e){return null}},
  set:async(k,v)=>{try{const d=await open();await new Promise(res=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=res})}catch(e){}}}})();
/* extra = {member_id, ward, detail}; needs supabase/reports.sql. Falls back to the basic row if those columns are not there yet. */
async function writeActivity(user,action,count,extra){if(!user||!user.id||!user.email)return{error:new Error('A signed-in user is required to record activity.')};
  const base={user_id:user.id,user_email:user.email.toLowerCase(),action,record_count:count||1};
  try{let r=await sb.from('tester_activity').insert(extra?{...base,...extra}:base);
    if(r.error&&extra)r=await sb.from('tester_activity').insert({...base,action:action==='status_change'?'member_edit':action});
    return r}
  catch(error){return{error}}}
const actInfo=m=>{const n=Number(m&&m.id);return{member_id:Number.isSafeInteger(n)?n:null,ward:m&&m.ward||null}};
async function fetchAll(){const c=await sb.from('members').select('id',{count:'exact',head:true});if(c.error)throw c.error;const n=c.count||0;
  const pages=await Promise.all(Array.from({length:Math.ceil(n/1000)},(_,i)=>sb.from('members').select('*').order('id').range(i*1000,i*1000+999)));
  return pages.flatMap(p=>{if(p.error)throw p.error;return p.data}).map(fromRow)}
const applyChange=(l,p)=>{if(p.eventType==='DELETE')return l.filter(x=>x.id!==p.old.id);const m=fromRow(p.new);return l.some(x=>x.id===m.id)?l.map(x=>x.id===m.id?m:x):[m,...l]};
const SAMPLE0={name:'Ravi Kumar',relType:'F',relName:'Ramesh',house:'4-2-18',street:'VT Colony',phone:'',village:'Nalgonda',ward:'12'};

/* ============ MESSAGE TEMPLATE: python-style {name} placeholders ============ */
const KEYS=['name','relation','relation_type','relation_name','address','street','phone','ward','village'];
const relText=m=>[RELS[m.relType]||m.relType,m.relName].filter(Boolean).join(': ');
const valuesOf=m=>({name:m.name,relation:relText(m),relation_type:RELS[m.relType]||m.relType||'',relation_name:m.relName,address:m.house,street:m.street,phone:m.phone,ward:LBL(m.ward),village:m.village});
const fill=(t,m)=>{const v=valuesOf(m);return t.replace(/\{(\w+)\}/g,(s,k)=>{const x=v[k.toLowerCase()];return x===undefined?s:(x||'')}).replace(/ {2,}/g,' ')};
const unknown=t=>[...new Set([...t.matchAll(/\{(\w+)\}/g)].map(x=>x[1].toLowerCase()).filter(k=>!KEYS.includes(k)))];

/* ============ HELPERS ============ */
const digits=p=>(p||'').replace(/\D/g,'');
const ten=p=>{let d=digits(p);if(d.length===12&&d.startsWith('91'))d=d.slice(2);else if(d.length===11&&d[0]==='0')d=d.slice(1);return d};
const validPhone=p=>/^[6-9]\d{9}$/.test(ten(p));
const waNum=p=>'91'+ten(p);
const CO=new Intl.Collator('en',{sensitivity:'base',numeric:true});
const cmp=(a,b)=>{const x=(a.street||'').trim(),y=(b.street||'').trim();if(!x!==!y)return x?-1:1;return CO.compare(x,y)||CO.compare((a.name||'').trim(),(b.name||'').trim())};
/* ============ SEARCH ============
   Every word you type must appear somewhere, in any order: "Srinivas Ravula" finds "Ravula Srinivas Reddy".
   Spelling-tolerant for common Telugu name spellings: Sreenivas/Srinivas/Shrinivas, Reddy/Reddi, Lakshmi/Laxmi. */
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const SPELL=[[/ksh|ks/g,'x'],[/ee|ii|ie/g,'i'],[/oo|uu|ou/g,'u'],[/aa/g,'a'],[/([tdbkgpcsj])h/g,'$1'],[/w/g,'v'],[/z/g,'j'],[/q/g,'k'],[/ck/g,'k'],[/([a-z])\1+/g,'$1'],[/y\b/g,'i']];
const sound=s=>SPELL.reduce((x,[r,v])=>x.replace(r,v),norm(s));
const hay=m=>m._h||(m._h=(()=>{const name=norm(m.name),rest=norm([m.relType,RELS[m.relType],m.relName,m.house,m.street,m.phone,m.village,m.review?'review '+m.review:'',STATUS[m.status]?STATUS[m.status].label:'',LBL(m.ward),m.ward==='mixed'?'':'ward'+m.ward,m.psNo?'ps '+m.psNo+' ps'+m.psNo+' booth '+m.psNo:'',m.serial?'sl '+m.serial+' serial '+m.serial:'',m.psName].join(' '));
  const sName=sound(m.name),all=name+' '+rest;
  return{name,sName,all:all+' '+name.replace(/ /g,''),sAll:sound(all)+' '+sName.replace(/ /g,'')}})());
/* Returns null when nothing is typed, otherwise a function giving a score (lower = better) or -1 for no match */
function searcher(q){const words=norm(q).split(' ').filter(Boolean);if(!words.length)return null;const sw=words.map(sound),full=words.join(' '),sfull=sw.join(' ');
  /* House numbers like 7-1-155/A: match them exactly, not as separate digits */
  const raw=String(q).toLowerCase().replace(/\s+/g,'');if(/\d/.test(raw)&&/[-\/]/.test(raw))return m=>(String(m.house||'').toLowerCase().replace(/\s+/g,'').includes(raw)?0:-1);
  return m=>{const h=hay(m);for(let i=0;i<words.length;i++)if(!h.all.includes(words[i])&&!h.sAll.includes(sw[i]))return -1;
    if(h.name===full||h.name.startsWith(full))return 0;
    const inName=words.every((w,i)=>h.name.includes(w)||h.sName.includes(sw[i]));
    if(inName)return h.sName.startsWith(sfull)?1:2;
    return words.some((w,i)=>h.name.includes(w)||h.sName.includes(sw[i]))?3:4}}
/* Matching members, best name matches first (keeps the usual order inside each group) */
const searchList=(list,q)=>{const f=searcher(q);if(!f)return list;const out=[];list.forEach((m,i)=>{const s=f(m);if(s>=0)out.push([s,i,m])});out.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);return out.map(x=>x[2])};
const sameMember=(x,m)=>x.id!==m.id&&x.ward===m.ward&&x.name.trim().toLowerCase()===m.name.trim().toLowerCase()&&((m.phone&&x.phone===m.phone)||(m.house&&(x.house||'').toLowerCase()===m.house.toLowerCase())||(!m.phone&&!m.house));
const isDup=(list,m)=>list.some(x=>sameMember(x,m));
/* Fast duplicate lookup for big imports: index by ward + name */
const dupIndex=list=>{const ix=new Map();const k=m=>m.ward+'|'+m.name.trim().toLowerCase();const add=m=>{const key=k(m);if(!ix.has(key))ix.set(key,[]);ix.get(key).push(m)};list.forEach(add);return{add,find:m=>(ix.get(k(m))||[]).find(x=>sameMember(x,m))}};
function parseCSV(t){const rows=[];let r=[],c='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch=='"'){if(t[i+1]=='"'){c+='"';i++}else q=false}else c+=ch}else if(ch=='"')q=true;else if(ch==','){r.push(c);c=''}else if(ch=='\n'||ch=='\r'){if(ch=='\r'&&t[i+1]=='\n')i++;r.push(c);rows.push(r);r=[];c=''}else c+=ch}if(c||r.length){r.push(c);rows.push(r)}return rows.filter(x=>x.some(y=>y.trim()))}
const HM={ward:'ward',name:'name',reltype:'relType',relationtype:'relType',relname:'relName',relationname:'relName',houseno:'house',house:'house',housenumber:'house',address:'house',street:'street',streetarea:'street',area:'street',phone:'phone',mobile:'phone',phonenumber:'phone',village:'village',villagetown:'village',town:'village',age:'age',status:'status',voterstatus:'status',registration:'status',registered:'status',psno:'psNo',pollingstationno:'psNo',pollingstationnumber:'psNo',boothno:'psNo',partno:'psNo',psname:'psName',pollingstationname:'psName',pollingstation:'psName',boothname:'psName',serialno:'serial',slno:'serial',serial:'serial',serialnumber:'serial'};
const csvOut=l=>['ward,name,relType,relName,house,street,phone,village,age,status,psNo,psName,serialNo'].concat(l.map(m=>[m.ward,m.name,m.relType,m.relName,m.house,m.street,m.phone,m.village,m.age||'',m.status||'',m.psNo||'',m.psName||'',m.serial||''].map(x=>'"'+String(x||'').replace(/"/g,'""')+'"').join(','))).join('\n');

/* ============ COMPONENTS ============ */
/* Line icons (24x24, stroke) */
const IC={back:'M15 18l-6-6 6-6',fwd:'M9 18l6-6-6-6',search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
 mic:'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
 home:'M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
 users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
 plus:'M12 5v14M5 12h14',msg:'M7.9 20A9 9 0 1 0 4 16.1L2 22z',
 gear:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
 phone:'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2z',
 sms:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
 more:'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
 alert:'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
 image:'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
 x:'M18 6L6 18M6 6l12 12',pin:'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
 house:'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',family:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
 cake:'M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8M4 16h16M2 21h20M12 11V7M12 4h.01',village:'M3 21h18M5 21V10l4-3 4 3v11M13 21V6l6 4v11',
 chart:'M3 3v18h18M7 16v-5M12 16V8M17 16v-9',edit:'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',trash:'M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2'};
const Icon=({n,s=22,w=2})=>html`<svg className="ico" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth=${w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${IC[n]}/></svg>`;
const AV_COLORS=['#7C3AED','#DB2777','#0E7490','#C2410C','#15803D','#4F46E5','#A21CAF','#0F766E','#B91C1C','#1D4ED8'];
const initials=n=>(n||'?').trim().split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
const avColor=n=>{let h=0;for(const c of (n||''))h=(h*31+c.charCodeAt(0))|0;return AV_COLORS[Math.abs(h)%AV_COLORS.length]};
const Avatar=({name,big})=>html`<span className=${'avt'+(big?' big':'')} style=${{background:avColor(name)}} aria-hidden="true">${initials(name)}</span>`;
const fmt=n=>Number(n||0).toLocaleString('en-IN');
const Head=({title,sub,onBack,right,more,menuEl})=>html`<header>${onBack?html`<button className="hb" onClick=${onBack} aria-label="Back"><${Icon} n="back"/></button>`:html`<span className="logo" aria-hidden="true">MLC</span>`}
 <div className="ht"><b>${title}</b>${sub&&html`<small>${sub}</small>`}</div>${right}${more&&html`<button className="hb" onClick=${more} aria-label="More options"><${Icon} n="more"/></button>`}${menuEl}</header>`;
const SearchBar=({value,onChange,ph,inputRef,onMic})=>html`<div className="sb"><span className="sbi"><${Icon} n="search" s=${19}/></span><input ref=${inputRef} type="search" value=${value} onChange=${e=>onChange(e.target.value)} placeholder=${ph} aria-label=${ph}/>
 ${value?html`<button className="sbx" onClick=${()=>onChange('')} aria-label="Clear search"><${Icon} n="x" s=${18}/></button>`:onMic&&html`<button className="sbx" onClick=${onMic} aria-label="Voice search"><${Icon} n="mic" s=${19}/></button>`}</div>`;
const WardBadge=({w})=>html`<span className=${'badge'+(w==='mixed'?' mx':'')}>${LBL(w)}</span>`;
const WardTile=({w,onClick,todo,total})=>html`<button className=${'tile'+(w==='mixed'?' mix':'')} onClick=${onClick} aria-label=${LBL(w)+', '+(total||0)+' members'+(todo?', '+todo+' not registered':'')}>
 ${w==='mixed'?html`<b className="tn sm">Mixed</b><small>Data</small>`:html`<b className="tn">${w}</b><small>Ward</small>`}<span className="tc">${fmt(total)}</span>${todo>0&&html`<span className="todo">${todo}</span>`}</button>`;
const StatusBadge=({s})=>STATUS[s]?html`<span className=${'sbadge '+s}><i></i>${STATUS[s].label}</span>`:null;
/* Filter tabs for a member list: All / Not registered / Registered / Unknown, with counts */
function StatusTabs({list,value,onChange}){const n={all:list.length,not_registered:0,registered:0,'':0};list.forEach(m=>{n[m.status||'']++});
  const tabs=[['all','All'],['not_registered','Not registered'],['registered','Registered'],['','Unknown']].filter(([k])=>k==='all'||n[k]>0||value===k);
  if(tabs.length<2)return null;
  return html`<div className="tabs" role="tablist">${tabs.map(([k,l])=>html`<button key=${k||'unknown'} role="tab" aria-selected=${value===k} className=${'tab '+(k||'unknown')+(value===k?' on':'')} onClick=${()=>onChange(k)}>${l}<b>${fmt(n[k])}</b></button>`)}</div>`}
const CONTACT_LABELS={call:'Call',sms:'SMS',whatsapp:'WhatsApp'};
const CONTACT_ICON={whatsapp:'msg',sms:'sms',call:'phone'};
const CONTACT_ORDER=['whatsapp','sms','call'];
function ContactStatus({statuses}){return html`<span className="cst">${CONTACT_ORDER.map(a=>{const st=statuses&&statuses[a];const t=st?`${CONTACT_LABELS[a]} done ${new Date(st.at).toLocaleString()}`:`${CONTACT_LABELS[a]} not done`;
  return html`<span key=${a} className=${'cdot'+(st?' done':'')} title=${t} aria-label=${t} role="img"><${Icon} n=${CONTACT_ICON[a]} s=${12} w=${2.4}/></span>`})}</span>`}
function Field({label,req,err,children}){return html`<label className="f"><span>${label}${req?' *':''}</span>${children}${err&&html`<em>${err}</em>`}</label>`}
function Acts({m,msgFor,onWa,onSms,onCall,big}){const has=validPhone(m.phone);const body=encodeURIComponent(fill(msgFor(m),m));const ask=m.status==='not_registered';
  return html`<div className=${'acts'+(big?' big':'')}><a className=${'act wa'+(ask?' ask':'')+(has?'':' off')} href=${has?`https://wa.me/${waNum(m.phone)}?text=${body}`:undefined} target="_blank" rel="noopener" onClick=${e=>has&&onWa(e,m)}><${Icon} n="msg" s=${18}/><span>${!has?'No phone number':ask?'Ask to register':'WhatsApp'}</span></a>
   <a className=${'act ic'+(has?'':' off')} href=${has?`sms:${ten(m.phone)}?body=${body}`:undefined} onClick=${e=>has&&onSms(e,m)} aria-label="SMS"><${Icon} n="sms" s=${18}/>${big&&html`<span>SMS</span>`}</a>
   <a className=${'act ic'+(has?'':' off')} href=${has?`tel:${ten(m.phone)}`:undefined} onClick=${()=>has&&onCall(m)} aria-label="Call"><${Icon} n="phone" s=${18}/>${big&&html`<span>Call</span>`}</a></div>`}
const MemberCard=({m,showWard,onOpen,contactStatus,team,me,...p})=>html`<article className=${'mem'+(m.status?' st-'+m.status:'')}>
  <div className="mh" role="button" tabIndex="0" onClick=${()=>onOpen(m)} onKeyDown=${e=>{if(e.key==='Enter')onOpen(m)}}><${Avatar} name=${m.name}/>
   <div className="mi"><b>${m.name}</b>${(m.relName||m.house)&&html`<span className="ms"><span>${relText(m)}${m.relName&&m.house?' · ':''}<span className="nw">${m.house}</span></span></span>`}${m.street&&html`<span className="ms"><${Icon} n="pin" s=${12}/>${m.street}</span>`}<${TeamLine} list=${team} me=${me}/>
    ${(m.status||showWard||m.review||m.psNo||m.serial)&&html`<span className="mt"><${StatusBadge} s=${m.status}/>${showWard&&html`<${WardBadge} w=${m.ward}/>`}${(m.psNo||m.serial)&&html`<span className="badge ps">${[m.psNo&&'PS '+m.psNo,m.serial&&'Sl '+m.serial].filter(Boolean).join(' · ')}</span>`}${m.review&&html`<span className="badge rv">Review</span>`}</span>`}</div>
   <${ContactStatus} statuses=${contactStatus}/></div><${Acts} m=${m} ...${p}/></article>`;
/* ============ TEAM CONTACTS + FAMILIES ============ */
const ago=t=>{const s=Math.max(0,(Date.now()-Date.parse(t))/1000);return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' hr ago':Math.floor(s/86400)+(s<172800?' day ago':' days ago')};
const isMe=(email,me)=>!!(email&&me&&email.toLowerCase()===me.toLowerCase());
const who=(email,me)=>isMe(email,me)?'You':shortName(email);
/* Adds one contact row to {memberId: [{email,action,at,family}]}, newest first, ignoring duplicates */
const addTeam=(map,e)=>{if(e.member_id==null)return map;const k=String(e.member_id);
  const c={email:String(e.user_email||'').toLowerCase(),action:String(e.action).replace('contact_',''),at:e.created_at,family:e.detail==='family'};
  const l=map[k]||[];if(l.some(x=>x.email===c.email&&x.action===c.action&&Math.abs(Date.parse(x.at)-Date.parse(c.at))<15000))return map;
  map[k]=[...l,c].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,20);return map};
const statusOf=list=>{const s={};(list||[]).forEach(c=>{if(!s[c.action]||Date.parse(c.at)>Date.parse(s[c.action].at))s[c.action]={at:c.at}});return s};
const TeamLine=({list,me})=>list&&list.length?html`<span className=${'tline'+(isMe(list[0].email,me)?' me':'')}><${Icon} n=${CONTACT_ICON[list[0].action]||'phone'} s=${12} w=${2.4}/>${who(list[0].email,me)} · ${list[0].family?'via family':CONTACT_LABELS[list[0].action]} · ${ago(list[0].at)}${list.length>1?html` <b>+${list.length-1}</b>`:''}</span>`:null;
/* Same ward + same house number = one family */
const houseKey=m=>{const h=String(m.house||'').toLowerCase().replace(/^\s*(h\.?\s*no\.?|hno|house\s*no\.?)\s*[:.\-]?\s*/,'').replace(/\s+/g,'');return h.length>=2?m.ward+'|'+h:null};
const firstName=n=>String(n||'').trim().split(/\s+/)[0]||'';
function FamilyBox({m,family,teamFor,me,onOpen,onMarkFamily}){const others=(family||[]).filter(x=>x.id!==m.id);if(!others.length)return null;
  const nNot=family.filter(x=>x.status==='not_registered').length,nReg=family.filter(x=>x.status==='registered').length;
  const pending=others.filter(x=>!teamFor(x).length);
  return html`<div className="sec"><h4>Family · same house</h4>
   <p className="fsum">${family.length} votes in this house${nReg?' · '+nReg+' registered':''}${nNot?' · '+nNot+' not registered':''}</p>
   <div className="flist">${others.map(x=>html`<button key=${x.id} className="frow" onClick=${()=>onOpen(x)}><${Avatar} name=${x.name}/><span className="ft"><b>${x.name}</b><small>${relText(x)||x.street}</small><${TeamLine} list=${teamFor(x)} me=${me}/></span><${StatusBadge} s=${x.status}/><span className="chev"><${Icon} n="fwd" s=${16}/></span></button>`)}</div>
   ${pending.length>0&&html`<button className="btn fam" onClick=${()=>onMarkFamily(pending)}><${Icon} n="users" s=${16}/>Spoke to the family: mark ${pending.length} more as contacted</button>`}</div>`}
function FamilyCard({g,teamFor,me,onOpen,onMarkFamily,onCall}){const ms=g.members,head=ms[0];
  const nNot=ms.filter(x=>x.status==='not_registered').length,nReg=ms.filter(x=>x.status==='registered').length;
  const best=ms.find(x=>validPhone(x.phone));const pending=ms.filter(x=>!teamFor(x).length);
  return html`<article className="fam-card"><div className="fh"><span className="ii"><${Icon} n="house" s=${18}/></span><span className="ft"><b>${head.house?'H.No. '+head.house:head.name}</b><small>${head.street||LBL(head.ward)}</small></span><span className="fc">${ms.length} ${ms.length>1?'votes':'vote'}</span></div>
   ${(nNot||nReg)&&html`<div className="fchips">${nNot>0&&html`<span className="sbadge not_registered"><i></i>${nNot} not registered</span>`}${nReg>0&&html`<span className="sbadge registered"><i></i>${nReg} registered</span>`}</div>`}
   <div className="flist">${ms.map(x=>html`<button key=${x.id} className="frow" onClick=${()=>onOpen(x)}><${Avatar} name=${x.name}/><span className="ft"><b>${x.name}</b><small>${relText(x)}</small><${TeamLine} list=${teamFor(x)} me=${me}/></span><${StatusBadge} s=${x.status}/><span className="chev"><${Icon} n="fwd" s=${16}/></span></button>`)}</div>
   <div className="facts">${best?html`<a className="act wa" href=${`tel:${ten(best.phone)}`} onClick=${()=>onCall(best)}><${Icon} n="phone" s=${17}/><span>Call ${firstName(best.name)}</span></a>`:html`<span className="mut nophone">No phone number in this family</span>`}
    ${pending.length>0&&ms.length>1&&html`<button className="act ic" onClick=${()=>onMarkFamily(pending)}><${Icon} n="users" s=${17}/><span>Spoke to family</span></button>`}</div></article>`}
/* Polling station no., name and serial no. Empty until the team adds them (for example after a call). */
function PollingBox({m,onSave}){const has=!!(m.psNo||m.psName||m.serial);const blank={psNo:m.psNo||'',psName:m.psName||'',serial:m.serial||''};
  const[ed,setEd]=useState(false);const[v,setV]=useState(blank);const[busy,setBusy]=useState(false);
  useEffect(()=>{setEd(false);setV({psNo:m.psNo||'',psName:m.psName||'',serial:m.serial||''})},[m.id,m.psNo,m.psName,m.serial]);
  const set=k=>e=>setV({...v,[k]:e.target.value});
  async function save(){setBusy(true);const ok=await onSave(m,{psNo:v.psNo.trim(),psName:v.psName.trim(),serial:v.serial.trim()});setBusy(false);if(ok)setEd(false)}
  return html`<div className="sec"><div className="sech"><h4>Polling station</h4>${!ed&&has&&html`<button className="linkbtn" onClick=${()=>setEd(true)}>Edit</button>`}</div>
   ${ed?html`<div className="pform"><label className="f"><span>Polling station no.</span><input inputMode="numeric" value=${v.psNo} onChange=${set('psNo')} placeholder="e.g. 112"/></label>
     <label className="f"><span>Serial no.</span><input inputMode="numeric" value=${v.serial} onChange=${set('serial')} placeholder="e.g. 845"/></label>
     <label className="f wide"><span>Polling station name</span><input value=${v.psName} onChange=${set('psName')} placeholder="e.g. ZPHS Panagal, Room 2"/></label></div>
     <div className="row"><button className="btn" onClick=${()=>{setEd(false);setV(blank)}}>Cancel</button><button className="btn fill" disabled=${busy} onClick=${save}>${busy?'Saving...':'Save'}</button></div>`
   :has?html`<div className="pgrid"><div><small>PS No.</small><b>${m.psNo||'—'}</b></div><div><small>Serial No.</small><b>${m.serial||'—'}</b></div><div className="wide"><small>Polling station name</small><b>${m.psName||'—'}</b></div></div>`
   :html`<button className="pempty" onClick=${()=>setEd(true)}><${Icon} n="plus" s=${18}/><span><b>Add polling station details</b><small>Not added yet. Ask on the call and add here.</small></span></button>`}</div>`}
function Detail({m,onStatus,onPolling,pos,onPrev,onNext,team,me,family,teamFor,onMarkFamily,...p}){const cs=p.contactStatus||{};
  const info=[['family','Relation',relText(m)],['house','House No.',m.house],['pin','Street / Area',m.street],['village','Village / Town',m.village],['cake','Age',m.age],['phone','Phone',m.phone],['alert','To check',m.review]].filter(r=>r[2]);
  return html`<div className="pad detail">
   ${pos&&html`<div className="pager"><button onClick=${onPrev} disabled=${!onPrev} aria-label="Previous member"><${Icon} n="back" s=${18}/></button><span>${fmt(pos[0])} of ${fmt(pos[1])}<small>Swipe left or right for the next member</small></span><button onClick=${onNext} disabled=${!onNext} aria-label="Next member"><${Icon} n="fwd" s=${18}/></button></div>`}
   <div className="dhero"><${Avatar} big name=${m.name}/><h2>${m.name}</h2><div className="brow"><${WardBadge} w=${m.ward}/><${StatusBadge} s=${m.status}/>${m.review&&html`<span className="badge rv">Review</span>`}</div></div>
   <div className="sec"><h4>Voter status</h4><div className="seg" role="group" aria-label="Voter status">${[['not_registered','Not registered'],['registered','Registered'],['','Unknown']].map(([k,l])=>html`<button key=${k||'u'} className=${'sg '+(k||'unknown')+((m.status||'')===k?' on':'')} aria-pressed=${(m.status||'')===k} onClick=${()=>{if((m.status||'')!==k)onStatus(m,k)}}>${l}</button>`)}</div></div>
   <div className="sec"><h4>Details</h4><div className="ilist">${info.map(([i,k,v])=>html`<div key=${k} className="irow"><span className="ii"><${Icon} n=${i} s=${18}/></span><span><small>${k}</small><b>${v}</b></span></div>`)}</div></div>
   <${PollingBox} m=${m} onSave=${onPolling}/>
   <${FamilyBox} m=${m} family=${family} teamFor=${teamFor} me=${me} onOpen=${p.onOpen} onMarkFamily=${onMarkFamily}/>
   <div className="sec"><h4>Contact history · whole team</h4><div className="chist">${CONTACT_ORDER.map(a=>{const last=(team||[]).find(c=>c.action===a);return html`<div key=${a} className=${'ch1'+(last?' done':'')}><${Icon} n=${CONTACT_ICON[a]} s=${18}/><span>${CONTACT_LABELS[a]}</span><small>${last?who(last.email,me)+' · '+ago(last.at):'Not yet'}</small></div>`})}</div>
    ${team&&team.length>0?html`<div className="hlist">${team.slice(0,8).map((c,i)=>html`<div key=${i} className="hrow"><${Icon} n=${CONTACT_ICON[c.action]||'phone'} s=${14}/><b>${who(c.email,me)}</b><span>${c.family?'marked via family':CONTACT_LABELS[c.action]}</span><small>${new Date(c.at).toLocaleString([],{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small></div>`)}</div>`:html`<p className="mut" style=${{margin:'10px 0 0'}}>Nobody in the team has contacted this person yet.</p>`}</div>
   <div className="dbar"><${Acts} big m=${m} ...${p}/></div></div>`}
const Sky=()=>html`<svg className="sky" viewBox="0 0 400 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="#f7b6d2"><rect x="0" y="60" width="40" height="30"/><rect x="45" y="45" width="30" height="45"/><rect x="80" y="55" width="35" height="35"/><path d="M130 90V50a30 30 0 0 1 60 0v40z"/><rect x="140" y="20" width="6" height="30"/><rect x="174" y="20" width="6" height="30"/><rect x="200" y="50" width="35" height="40"/><rect x="240" y="35" width="28" height="55"/><rect x="272" y="58" width="40" height="32"/><path d="M320 90V60a22 22 0 0 1 44 0v30z"/><rect x="368" y="50" width="32" height="40"/></g></svg>`;

function Login(){
  const[em,setEm]=useState('');const[pw,setPw]=useState('');const[err,setErr]=useState('');const[busy,setBusy]=useState(false);
  async function go(){if(!em.trim()||!pw){setErr('Enter the email and password.');return}setBusy(true);setErr('');
    const{error}=await sb.auth.signInWithPassword({email:em.trim(),password:pw});setBusy(false);if(error)setErr(navigator.onLine?'Wrong email or password.':'No internet connection.')}
  return html`<div className="login"><div className="lcard"><div className="lbadge">MLC</div><h2>Ward-wise List</h2><p className="mut">Sign in with the team email and password.</p>
   <label className="f"><span>Email</span><input type="email" autoComplete="username" value=${em} onChange=${e=>setEm(e.target.value)}/></label>
   <label className="f"><span>Password</span><input type="password" autoComplete="current-password" value=${pw} onChange=${e=>setPw(e.target.value)} onKeyDown=${e=>{if(e.key==='Enter')go()}}/></label>
   ${err&&html`<p className="err" role="alert">${err}</p>`}<button className="btn fill" style=${{width:'100%'}} disabled=${busy} onClick=${go}>${busy?'Signing in...':'Sign in'}</button>
   <p className="mut activity-disclosure">Tester activity may be logged for ${ADMIN_EMAIL}: sign-ins, member changes, and Call/SMS/WhatsApp clicks. Your Call/SMS/WhatsApp clicks are shown to the team so nobody calls the same person twice. Passwords and message text are not recorded. The dashboard shows 30 days; stored records remain in Supabase until deleted.</p></div></div>`;
}

function MemberForm({init,members,onSave,onCancel}){
  const[f,setF]=useState(init||{ward:'',name:'',relType:'F',relName:'',house:'',street:'',phone:'',village:'Nalgonda'});
  const[e,setE]=useState({}); const set=k=>ev=>setF({...f,[k]:ev.target.value});
  function submit(){const er={};
    if(!f.ward)er.ward='Choose a ward or Mixed Data.'; if(!f.name.trim())er.name='Enter the member name.';
    if(f.phone&&!validPhone(f.phone))er.phone='Enter a valid 10-digit mobile number starting with 6 to 9.';
    const m={...f,id:f.id||'m'+Date.now(),name:f.name.trim(),sample:false};
    if(!Object.keys(er).length&&isDup(members,m))er.name='This member already exists in '+LBL(m.ward)+'.';
    setE(er); if(!Object.keys(er).length)onSave(m)}
  return html`<div className="pad"><${Field} label="Ward Number" req err=${e.ward}><select value=${f.ward} onChange=${set('ward')}><option value="">Select ward (1 - 48)</option>${WARDS.map(w=>html`<option key=${w} value=${w}>Ward ${w}</option>`)}<option value="mixed">Mixed Data</option></select><//>
   <${Field} label="Voter Status"><select value=${f.status||''} onChange=${set('status')}><option value="">Unknown</option>${Object.entries(STATUS).map(([k,v])=>html`<option key=${k} value=${k}>${v.icon} ${v.label}</option>`)}</select><//>
   <${Field} label="Member Name" req err=${e.name}><input value=${f.name} onChange=${set('name')} placeholder="Enter member name"/><//>
   <div className="row"><${Field} label="Relation Type"><select value=${f.relType} onChange=${set('relType')}>${Object.entries(RELS).map(([k,v])=>html`<option key=${k} value=${k}>${k} - ${v}</option>`)}</select><//>
   <${Field} label="Relation Name"><input value=${f.relName} onChange=${set('relName')} placeholder="Enter relation name"/><//></div>
   <${Field} label="House Number / Address"><input value=${f.house} onChange=${set('house')} placeholder="e.g. 4-2-18"/><//>
   <${Field} label="Street / Area"><input value=${f.street} onChange=${set('street')} placeholder="Enter street or area"/><//>
   <${Field} label="Phone Number" err=${e.phone}><input type="tel" inputMode="numeric" value=${f.phone} onChange=${set('phone')} placeholder="Enter phone number"/><//>
   <${Field} label="Village/Town Name"><input value=${f.village} onChange=${set('village')} placeholder="Enter village or town"/><//>
   <div className="row"><${Field} label="Polling Station No."><input inputMode="numeric" value=${f.psNo||''} onChange=${set('psNo')} placeholder="Optional"/><//><${Field} label="Serial No."><input inputMode="numeric" value=${f.serial||''} onChange=${set('serial')} placeholder="Optional"/><//></div>
   <${Field} label="Polling Station Name"><input value=${f.psName||''} onChange=${set('psName')} placeholder="Optional"/><//>
   <div className="row"><button className="btn" onClick=${onCancel}>Cancel</button><button className="btn fill" onClick=${submit}>Save Member</button></div></div>`;
}

/* ============ ADMIN REPORTS ============ */
const DAY=864e5;
const startOfDay=t=>{const x=new Date(t);x.setHours(0,0,0,0);return x.getTime()};
const PERIODS=[['today','Today'],['yesterday','Yesterday'],['7d','Last 7 days'],['30d','Last 30 days']];
const periodRange=p=>{const t0=startOfDay(Date.now());return p==='today'?[t0,t0+DAY]:p==='yesterday'?[t0-DAY,t0]:p==='7d'?[t0-6*DAY,t0+DAY]:[t0-29*DAY,t0+DAY]};
const shortName=e=>{const s=(e||'').split('@')[0].replace(/[._\d]+/g,' ').trim();return s?s.replace(/\b\w/g,c=>c.toUpperCase()):e};
const isContact=e=>e.action&&e.action.startsWith('contact_');
const dateText=t=>new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
function Reports({members}){
  const[events,setEvents]=useState(null);const[err,setErr]=useState('');const[busy,setBusy]=useState(false);const[p,setP]=useState('today');const[wsort,setWsort]=useState('low');
  async function load(){setBusy(true);setErr('');const since=new Date(startOfDay(Date.now())-29*DAY).toISOString();
    try{let all=[];for(let from=0;from<30000;from+=1000){const{data,error}=await sb.from('tester_activity').select('*').gte('created_at',since).order('created_at',{ascending:false}).range(from,from+999);
        if(error)throw error;all=all.concat(data||[]);if(!data||data.length<1000)break}setEvents(all)}
    catch(e){setErr('Could not load the report: '+(navigator.onLine?(e&&e.message||String(e)):'no internet connection.'))}finally{setBusy(false)}}
  useEffect(()=>{load()},[]);
  if(!events)return html`<div className="pad">${err?html`<div className="card"><p className="err" role="alert">${err}</p><button className="btn fill" onClick=${load}>Try again</button></div>`:html`<div className="empty">Loading report...</div>`}</div>`;
  const[a,b]=periodRange(p);const ev=events.filter(e=>{const t=Date.parse(e.created_at);return t>=a&&t<b});
  const contacts=ev.filter(e=>isContact(e)&&e.detail!=='family');const cnt=k=>contacts.filter(e=>e.action==='contact_'+k).length;
  const people=new Set(ev.filter(e=>isContact(e)&&e.member_id!=null).map(e=>String(e.member_id)));
  const regMarked=ev.filter(e=>e.action==='status_change'&&e.detail==='registered').length;
  const added=ev.filter(e=>e.action==='member_add').reduce((s,e)=>s+(e.record_count||1),0);
  const team={};ev.forEach(e=>{if(e.action==='sign_in'&&!team[e.user_email])return;const u=team[e.user_email]=team[e.user_email]||{email:e.user_email,whatsapp:0,sms:0,call:0,people:new Set(),adds:0,reg:0,last:e.created_at};
    if(isContact(e)){if(e.detail!=='family')u[e.action.slice(8)]++;if(e.member_id!=null)u.people.add(String(e.member_id))}
    else if(e.action==='member_add')u.adds+=e.record_count||1;else if(e.action==='status_change'&&e.detail==='registered')u.reg++;
    if(Date.parse(e.created_at)>Date.parse(u.last))u.last=e.created_at});
  const rows=Object.values(team).map(u=>({...u,total:u.whatsapp+u.sms+u.call})).sort((x,y)=>y.total-x.total||y.adds-x.adds);
  const active=new Set(ev.map(e=>e.user_email)).size;
  /* Daily contacts, last 14 days */
  const t0=startOfDay(Date.now());const days=Array.from({length:14},(_,i)=>t0-(13-i)*DAY);const dc={};
  events.filter(e=>isContact(e)&&e.detail!=='family').forEach(e=>{const k=startOfDay(Date.parse(e.created_at));dc[k]=(dc[k]||0)+1});const mx=Math.max(1,...days.map(d=>dc[d]||0));
  /* Not-registered follow-up by ward (everyone contacted in the last 30 days) */
  const reached=new Set(events.filter(e=>isContact(e)&&e.member_id!=null).map(e=>String(e.member_id)));
  const wp={};members.forEach(m=>{if(m.status!=='not_registered')return;const w=wp[m.ward]=wp[m.ward]||{ward:m.ward,total:0,reached:0};w.total++;if(reached.has(String(m.id)))w.reached++});
  const wards=Object.values(wp).map(w=>({...w,pct:w.total?Math.round(w.reached*100/w.total):0})).sort((x,y)=>wsort==='low'?(x.pct-y.pct||y.total-x.total):(y.pct-x.pct||y.total-x.total));
  const nrTotal=wards.reduce((s,w)=>s+w.total,0),nrReached=wards.reduce((s,w)=>s+w.reached,0),nrPct=nrTotal?Math.round(nrReached*100/nrTotal):0;
  const hasIds=events.some(e=>e.member_id!=null);
  const label=PERIODS.find(x=>x[0]===p)[1];
  const when=p==='today'||p==='yesterday'?dateText(a):dateText(a)+' – '+dateText(b-1);
  const summary=[`📊 *MLC Ward-wise List – ${label} report*`,`🗓 ${when}`,'',
    `📞 Contacts: *${fmt(contacts.length)}* (WhatsApp ${fmt(cnt('whatsapp'))} · SMS ${fmt(cnt('sms'))} · Call ${fmt(cnt('call'))})`,
    `👥 People reached: *${fmt(people.size)}*`,`✅ Marked registered: *${fmt(regMarked)}*`,`➕ Members added: *${fmt(added)}*`,`🧑‍🤝‍🧑 Active team members: *${active}*`,
    `⚠️ Not registered followed up (30 days): *${fmt(nrReached)} of ${fmt(nrTotal)}* (${nrPct}%)`,
    ...(rows.length?['','*Team*',...rows.slice(0,10).map((u,i)=>`${i+1}. ${shortName(u.email)} – ${fmt(u.total)} contacts, ${fmt(u.people.size)} people`)]:[]),
    ...(wards.length?['','*Wards needing follow-up*',...wards.slice().sort((x,y)=>x.pct-y.pct||y.total-x.total).slice(0,5).map(w=>`• ${LBL(w.ward)}: ${w.pct}% (${fmt(w.reached)}/${fmt(w.total)})`)]:[])].join('\n');
  async function share(){try{if(navigator.share){await navigator.share({text:summary});return}}catch(x){if(x&&x.name==='AbortError')return}
    window.open('https://wa.me/?text='+encodeURIComponent(summary),'_blank','noopener')}
  return html`<div className="pad reports">
    <div className="tabs" role="tablist">${PERIODS.map(([k,l])=>html`<button key=${k} role="tab" aria-selected=${p===k} className=${'tab'+(p===k?' on':'')} onClick=${()=>setP(k)}>${l}</button>`)}</div>
    <p className="count">${when} · <button className="linkbtn" disabled=${busy} onClick=${load}>${busy?'Refreshing...':'Refresh'}</button></p>
    <div className="kpis">
     <div className="kpi"><small>Contacts</small><b>${fmt(contacts.length)}</b><span>WA ${fmt(cnt('whatsapp'))} · SMS ${fmt(cnt('sms'))} · Call ${fmt(cnt('call'))}</span></div>
     <div className="kpi"><small>People reached</small><b>${fmt(people.size)}</b><span>different members</span></div>
     <div className="kpi ok"><small>Marked registered</small><b>${fmt(regMarked)}</b><span>status changed</span></div>
     <div className="kpi"><small>Active team</small><b>${fmt(active)}</b><span>${fmt(added)} members added</span></div>
    </div>
    <button className="act wa sharebtn" onClick=${share}><${Icon} n="msg" s=${20}/><span>Share ${label.toLowerCase()} report on WhatsApp</span></button>
    <div className="sec"><h4>Daily contacts · last 14 days</h4><div className="bars" role="img" aria-label="Daily contacts for the last 14 days">${days.map(d=>{const v=dc[d]||0;return html`<div key=${d} className=${'bar'+(d===t0?' today':'')}><em>${v||''}</em><i style=${{height:Math.max(3,Math.round(v*100/mx))+'%'}}></i><small>${new Date(d).getDate()}</small></div>`})}</div></div>
    <div className="sec"><h4>Team · ${label.toLowerCase()}</h4>${rows.length?html`<div className="team">${rows.map((u,i)=>html`<div key=${u.email} className="trow"><span className="rank">${i+1}</span><${Avatar} name=${shortName(u.email)}/><span className="tt"><b>${shortName(u.email)}</b><small>WA ${u.whatsapp} · SMS ${u.sms} · Call ${u.call}${u.adds?' · +'+u.adds+' added':''}${u.reg?' · '+u.reg+' registered':''}</small><small>Last active ${new Date(u.last).toLocaleString([],{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small></span><span className="tn"><b>${fmt(u.total)}</b><small>${fmt(u.people.size)} people</small></span></div>`)}</div>`:html`<p className="mut">No team activity in this period.</p>`}</div>
    <div className="sec"><div className="sech"><h4>Not registered follow-up by ward</h4><button className="linkbtn" onClick=${()=>setWsort(wsort==='low'?'high':'low')}>${wsort==='low'?'Lowest first':'Highest first'}</button></div>
     <div className="wtot"><b>${nrPct}%</b><span>${fmt(nrReached)} of ${fmt(nrTotal)} not-registered members contacted in the last 30 days</span></div>
     <div className="wlist">${wards.map(w=>html`<div key=${w.ward} className="wrow"><span className="wl">${LBL(w.ward)}</span><span className="prog"><i style=${{width:w.pct+'%'}} className=${w.pct>=75?'hi':w.pct>=35?'mid':'lo'}></i></span><span className="wv">${w.pct}%<small>${fmt(w.reached)}/${fmt(w.total)}</small></span></div>`)}</div></div>
    ${!hasIds&&html`<p className="mut">People reached and ward progress start counting from this update. Older activity was saved without member details.</p>`}
    <details className="activity-recent"><summary>Recent actions (${fmt(ev.length)})</summary><div className="activity-table-wrap"><table className="activity-table"><thead><tr><th>Time</th><th>Team member</th><th>Action</th><th>Ward</th></tr></thead><tbody>${ev.slice(0,150).map((e,i)=>html`<tr key=${e.id||i}><td>${new Date(e.created_at).toLocaleString()}</td><td>${e.user_email}</td><td>${e.action==='status_change'?'Status → '+(STATUS[e.detail]?STATUS[e.detail].label:'Unknown'):(ACTIVITY_LABELS[e.action]||e.action)}</td><td>${e.ward?LBL(e.ward):''}</td></tr>`)}</tbody></table></div></details>
    <p className="mut">Reports use account email, time, action, member and ward. Passwords and message text are never recorded.</p>
  </div>`}

/* ============ ADMIN: TEAM MEMBERS ============
   Uses the "team-admin" Supabase Edge Function (supabase/functions/team-admin), which checks that the caller is the admin. */
const APP_LINK='https://ravulasrinivas944-crypto.github.io/mlc-app2/download.html';
const genPass=()=>{const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';const a=new Uint32Array(10);crypto.getRandomValues(a);return Array.from(a,x=>c[x%c.length]).join('')};
async function teamCall(body){const{data,error}=await sb.functions.invoke('team-admin',{body});
  if(error){let msg=error.message||String(error);try{const j=error.context&&await error.context.json();if(j&&j.error)msg=j.error}catch(e){}
    if(/Failed to send|not found|404/i.test(msg))msg='The team-admin function is not set up in Supabase yet.';throw new Error(navigator.onLine?msg:'No internet connection.')}
  if(data&&data.error)throw new Error(data.error);return data}
const loginText=m=>`Namaste${m.name?' '+m.name:''} 🙏\nYour MLC Ward-wise List app login:\n\n📧 Email: ${m.email}\n🔑 Password: ${m.password}\n\n📲 Download the app: ${APP_LINK}`;
function TeamAdmin({setToast}){
  const[users,setUsers]=useState(null);const[err,setErr]=useState('');const[busy,setBusy]=useState(false);const[show,setShow]=useState(false);
  const[f,setF]=useState({name:'',email:'',password:genPass()});const[made,setMade]=useState(null);
  async function load(){setErr('');try{const d=await teamCall({action:'list'});setUsers((d.users||[]).sort((a,b)=>(b.admin-a.admin)||(a.disabled-b.disabled)||String(a.name||a.email).localeCompare(String(b.name||b.email))))}catch(e){setErr(e.message);setUsers([])}}
  useEffect(()=>{load()},[]);
  async function create(){const v={name:f.name.trim(),email:f.email.trim().toLowerCase(),password:f.password};
    if(!/^\S+@\S+\.\S+$/.test(v.email)){setErr('Enter a valid email address.');return}if(v.password.length<8){setErr('Password must be at least 8 characters.');return}
    setBusy(true);setErr('');try{await teamCall({action:'create',...v});setMade(v);setF({name:'',email:'',password:genPass()});setShow(false);load()}catch(e){setErr(e.message)}setBusy(false)}
  async function act(u,action,extra){if(action==='disable'&&!confirm('Stop '+(u.name||u.email)+' from signing in? You can enable them again later.'))return true;
    setBusy(true);try{await teamCall({action,id:u.id,...(extra||{})});setToast({text:(u.name||u.email)+': '+(action==='disable'?'disabled':action==='enable'?'enabled':'password changed')+'.'});load();return true}
    catch(e){setToast({text:'Could not update '+(u.name||u.email)+': '+e.message});return false}finally{setBusy(false)}}
  async function resetPw(u){const pw=prompt('New password for '+(u.name||u.email)+' (at least 8 characters):',genPass());if(!pw)return;
    if(pw.length<8){setToast({text:'Password must be at least 8 characters.'});return}if(await act(u,'password',{password:pw}))setMade({name:u.name,email:u.email,password:pw,reset:true})}
  function share(m){const tx=loginText(m);if(navigator.share){navigator.share({text:tx}).catch(()=>{});return}window.open('https://wa.me/?text='+encodeURIComponent(tx),'_blank','noopener')}
  const set=k=>e=>setF({...f,[k]:e.target.value});
  return html`<div className="pad">
   ${made&&html`<div className="card made"><h3>${made.reset?'Password changed':'Team member added'} ✓</h3><p className="mut">Send these login details to ${made.name||made.email}. The password is shown only now.</p>
     <div className="prev">${loginText(made)}</div><div className="row" style=${{marginTop:10}}><button className="act wa" onClick=${()=>share(made)}><${Icon} n="msg" s=${18}/><span>Send on WhatsApp</span></button><button className="btn" onClick=${()=>setMade(null)}>Done</button></div></div>`}
   <div className="card"><div className="ch"><span className="ci"><${Icon} n="users" s=${20}/></span><div><h3>Add team member</h3><p className="mut">They can sign in right away with this email and password.</p></div></div>
    <label className="f"><span>Name</span><input value=${f.name} onChange=${set('name')} placeholder="e.g. Ramesh"/></label>
    <label className="f"><span>Email</span><input type="email" autoComplete="off" value=${f.email} onChange=${set('email')} placeholder="name@gmail.com"/></label>
    <label className="f"><span>Password</span><div className="pwrow"><input type=${show?'text':'password'} autoComplete="new-password" value=${f.password} onChange=${set('password')}/><button className="btn" onClick=${()=>setShow(!show)}>${show?'Hide':'Show'}</button><button className="btn" onClick=${()=>{setF({...f,password:genPass()});setShow(true)}}>New</button></div></label>
    ${err&&html`<p className="err" role="alert">${err}</p>`}
    <button className="btn fill" style=${{width:'100%'}} disabled=${busy} onClick=${create}>${busy?'Please wait...':'Add member'}</button></div>
   <div className="sec"><div className="sech"><h4>Team${users?' ('+users.length+')':''}</h4><button className="linkbtn" onClick=${load}>Refresh</button></div>
    ${users===null?html`<p className="mut">Loading...</p>`:users.length===0?html`<p className="mut">No team members to show.</p>`:''}
    ${(users||[]).map(u=>html`<div key=${u.id} className=${'urow'+(u.disabled?' off':'')}><${Avatar} name=${u.name||shortName(u.email)}/><span className="tt"><b>${u.name||shortName(u.email)}${u.admin?' · Admin':''}</b><small>${u.email}</small><small>${u.disabled?'Disabled – cannot sign in':u.last_sign_in_at?'Last sign-in '+ago(u.last_sign_in_at):'Not signed in yet'}</small></span>
      ${!u.admin&&html`<span className="uacts"><button className="linkbtn" disabled=${busy} onClick=${()=>resetPw(u)}>Password</button><button className=${'linkbtn'+(u.disabled?'':' danger')} disabled=${busy} onClick=${()=>act(u,u.disabled?'enable':'disable')}>${u.disabled?'Enable':'Disable'}</button></span>`}</div>`)}</div>
   <p className="mut">Disabling keeps the person's past work in the reports but stops them signing in.</p></div>`}

function Settings({members,addMany,setStatusMany,onLogout,userEmail,activityIssue,onReports,onTeam}){
  const[csv,setCsv]=useState('');const[out,setOut]=useState('');const[info,setInfo]=useState('');const[busy,setBusy]=useState(false);
  const cnt=(w,s)=>members.filter(m=>m.ward===w&&(s===undefined||m.status===s)).length;
  async function doImport(text){const rows=parseCSV(text);if(rows.length<2){setInfo('No rows found. The first row must be the column names.');return}
    const hd=rows[0].map(h=>HM[h.toLowerCase().replace(/[^a-z]/g,'')]||null);let add=[],dup=0,bad=0;const ix=dupIndex(members);const upd={},newStatus=new Map();
    rows.slice(1).forEach((r,i)=>{const m={id:'i'+Date.now()+'-'+i,sample:false,relType:'F',relName:'',house:'',street:'',phone:'',village:'',ward:'',status:''};hd.forEach((k,j)=>{if(k)m[k]=(r[j]||'').trim()});
      m.ward=/mixed/i.test(m.ward)?'mixed':String(parseInt(m.ward,10)||'');m.phone=digits(m.phone).slice(-10);m.status=normStatus(m.status);
      if(!m.name||!(m.ward==='mixed'||WARDS.includes(m.ward))){bad++;return}
      const ex=ix.find(m);
      /* Already in the app: don't add it twice, but take the voter status from the file */
      if(ex){const cur=newStatus.has(ex.id)?newStatus.get(ex.id):ex.status;
        if(m.status&&cur!==m.status&&!String(ex.id).startsWith('i')){if(newStatus.has(ex.id))upd[cur]=upd[cur].filter(id=>id!==ex.id);(upd[m.status]=upd[m.status]||[]).push(ex.id);newStatus.set(ex.id,m.status)}else dup++;return}
      add.push(m);ix.add(m)});
    const nUpd=Object.values(upd).reduce((a,l)=>a+l.length,0);
    setBusy(true);setInfo(`Importing ${add.length} new records${nUpd?` and updating the voter status of ${nUpd} existing records`:''}. Keep this screen open...`);
    try{await addMany(add,n=>setInfo(`Imported ${n} of ${add.length}. Keep this screen open...`));for(const[s,ids]of Object.entries(upd))await setStatusMany(ids,s);
      setInfo(`Imported ${add.length} new records. Updated the voter status of ${nUpd} records already in the app. Skipped ${dup} duplicates and ${bad} rows with a missing name or invalid ward.`)}
    catch(e){setInfo('Import stopped: '+(navigator.onLine?e.message:'no internet connection.')+' Records imported before the error are saved. Importing the same file again skips them.')}setBusy(false)}
  return html`<div className="pad"><div className="card"><h3>Add or import member records</h3><p className="mut">Use the + button for one member. To add many, upload a CSV or paste it below. Column names: ward, name, relType, relName, house, street, phone, village, status. The Excel headers (Ward, House No, Street, Name, Rel Type, Relation Name, Mobile) also work. Use "mixed" as the ward for Mixed Data. Status can be "registered" or "not_registered"; if a member is already in the app, only their status is updated. Imported records appear on every team member’s phone.</p>
   <input type="file" accept=".csv,text/csv" disabled=${busy} onChange=${e=>{const f=e.target.files[0];if(f)f.text().then(doImport)}}/>
   <textarea style=${{marginTop:8}} value=${csv} onChange=${e=>setCsv(e.target.value)} placeholder="Paste CSV text here"/>
   <div className="row" style=${{marginTop:8}}><button className="btn fill" disabled=${busy} onClick=${()=>doImport(csv)}>${busy?'Importing...':'Import pasted CSV'}</button><button className="btn" onClick=${()=>setOut(csvOut(members))}>Show CSV of all records</button></div>
   ${info&&html`<p className="mut">${info}</p>`}${out&&html`<textarea readOnly value=${out} style=${{marginTop:8}}/>`}</div>
   <div className="card"><h3>Live data</h3><p className="mut">Records are stored online and shared with the whole team. Any addition, edit or deletion shows up on every phone within seconds. Saved data stays available to view without internet, but changes need a connection. Rows marked REVIEW have an uncertain Nalgonda spelling or a missing phone number.</p>
   ${activityIssue&&html`<p className="err" role="alert">Activity logging could not sync. Contact the administrator to check the Supabase activity-log setup.</p>`}
   <p className="mut">Tester activity may be logged for ${ADMIN_EMAIL}: sign-ins, member changes, and Call/SMS/WhatsApp button clicks. Call/SMS/WhatsApp clicks are also shown to the whole team so nobody calls the same person twice. Passwords and message contents are never logged. The dashboard shows 30 days; stored records remain in Supabase until deleted.</p>
   <div className="row"><button className="btn" onClick=${onLogout}>Log out</button></div></div>
   ${userEmail&&userEmail.toLowerCase()===ADMIN_EMAIL&&html`<button className="nudge rep" onClick=${onReports}><span className="ii"><${Icon} n="chart" s=${18}/></span><span><b>Reports & analytics</b><small>Daily report, team work, ward progress</small></span></button><button className="nudge rep" onClick=${onTeam}><span className="ii"><${Icon} n="users" s=${18}/></span><span><b>Team members</b><small>Add people, reset passwords, disable access</small></span></button>`}
   <div className="card"><h3>Records per ward (${members.length} total)</h3><table><thead><tr><th></th><th>⚠️ Not reg.</th><th>✅ Reg.</th><th>Total</th></tr></thead><tbody>${WARDS.concat('mixed').map(w=>html`<tr key=${w}><td>${LBL(w)}</td><td>${cnt(w,'not_registered')}</td><td>${cnt(w,'registered')}</td><td>${cnt(w)}</td></tr>`)}</tbody></table></div></div>`;
}

/* ============ APP ============ */
function App(){
  const[boot,setBoot]=useState(true);const[scr,setScr]=useState('home');const[ward,setWard]=useState('');
  const[q,setQ]=useState('');const[wq,setWq]=useState('');const[edit,setEdit]=useState(null);const[toast,setToast]=useState(null);
  const[noImg,setNoImg]=useState(false);const[sel,setSel]=useState(null);const[bk,setBk]=useState('home');const[menu,setMenu]=useState(false);
  const[session,setSession]=useState(undefined);const[cached,setCached]=useState(null);const[raw,setRaw]=useState([]);const[sync,setSync]=useState('');const[lim,setLim]=useState(150);const[activityIssue,setActivityIssue]=useState(false);
  const members=useMemo(()=>raw.slice().sort(cmp),[raw]);
  const[messageState,setMessageState]=useState({uid:null,msg:{text:'',saved:false},draft:'',editing:true});
  const[contactState,setContactState]=useState({uid:null,statuses:{}});
  const contactWriteQueues=useRef(new Map());
  async function logActivity(action,count,extra){if(!session||!session.user)return;const{error}=await writeActivity(session.user,action,count,extra);
    if(error){console.error('Tester activity could not be recorded.',error);setActivityIssue(true)}else setActivityIssue(false)}
  /* Live updates may deliver the same rows first, so never add an id twice */
  const mergeRows=rows=>setRaw(l=>{const byId=new Map(rows.map(r=>[r.id,r]));const out=l.map(x=>byId.has(x.id)?byId.get(x.id):x);const seen=new Set(l.map(x=>x.id));return out.concat(rows.filter(r=>!seen.has(r.id)))});
  async function addMany(list,progress){for(let i=0;i<list.length;i+=500){const chunk=list.slice(i,i+500);const{data,error}=await sb.from('members').insert(chunk.map(toRow)).select();if(error)throw error;mergeRows(data.map(fromRow));await logActivity('member_add',chunk.length);if(progress)progress(Math.min(i+500,list.length))}}
  async function setStatusMany(ids,status){for(let i=0;i<ids.length;i+=200){const chunk=ids.slice(i,i+200);const{data,error}=await sb.from('members').update({status,updated_at:new Date().toISOString()}).in('id',chunk).select();if(error)throw error;mergeRows(data.map(fromRow));await logActivity('member_edit',chunk.length)}}
  async function savePolling(m,v){const{data,error}=await sb.from('members').update({ps_no:v.psNo,ps_name:v.psName,serial_no:v.serial,updated_at:new Date().toISOString()}).eq('id',m.id).select().single();
    if(error){setToast({text:'Could not save polling details: '+(navigator.onLine?(/ps_no|ps_name|serial_no/.test(error.message)?'the polling columns are missing. Ask the administrator to run supabase/polling-station.sql.':error.message):'no internet connection.')});return false}
    mergeRows([fromRow(data)]);await logActivity('member_edit',1,{...actInfo(m),detail:'polling'});setToast({text:'Polling details saved for '+m.name+'.'});return true}
  async function setStatus(m,status){const{data,error}=await sb.from('members').update({status,updated_at:new Date().toISOString()}).eq('id',m.id).select().single();
    if(error){setToast({text:'Could not change the voter status: '+(navigator.onLine?(/status/.test(error.message)?'the status column is missing. Ask the administrator to run supabase/voter-status.sql.':error.message):'no internet connection.')});return}
    mergeRows([fromRow(data)]);await logActivity('status_change',1,{...actInfo(m),detail:status||'unknown'});setToast({text:m.name+': '+(STATUS[status]?STATUS[status].label:'status cleared')+'.'})}
  async function remove(id){const{error}=await sb.from('members').delete().eq('id',id);if(error){setToast({text:'Could not delete: '+(navigator.onLine?error.message:'no internet connection.')});return false}setRaw(l=>l.filter(x=>x.id!==id));await logActivity('member_delete');return true}
  async function logout(){await sb.auth.signOut();await idb.set('members',[]);setRaw([]);setCached(false);go('home')}
  const uid=session&&session.user.id;
  const contactStatuses=contactState.uid===uid?contactState.statuses:{};
  const activeMessage=messageState.uid===uid?messageState:{uid,msg:{text:'',saved:false},draft:'',editing:true};
  const msg=activeMessage.msg;const draft=activeMessage.draft;const editing=activeMessage.editing;
  const setMessagePart=part=>setMessageState(current=>({...((current.uid===uid)?current:{uid,msg:{text:'',saved:false},draft:'',editing:true}),...part,uid}));
  const setMsgL=value=>setMessagePart({msg:value});const setDraft=value=>setMessagePart({draft:value});const setEditing=value=>setMessagePart({editing:value});
  const setMsg=v=>{if(!uid)return;setMsgL(v);try{localStorage.setItem('mlc_msg_v2_'+uid,JSON.stringify(v))}catch(e){setToast({text:'Could not save your message on this phone.'})}
    sb.from('app_settings').upsert({key:'common_message_'+uid,value:v}).then(({error})=>{if(error)setToast({text:'Message saved on this phone only: '+(navigator.onLine?error.message:'no internet connection.')})})};
  const[photo,setPhoto]=useState(()=>{try{return localStorage.getItem('mlc_photo_v1')||''}catch(e){return ''}});
  /* Second message, sent automatically to members marked Not registered */
  const[regState,setRegState]=useState({uid:null,text:'',draft:'',editing:true});
  const reg=regState.uid===uid?regState:{uid,text:'',draft:'',editing:true};
  const setReg=part=>setRegState(c=>({...(c.uid===uid?c:{uid,text:'',draft:'',editing:true}),...part,uid}));
  function saveReg(text){if(!uid)return;setReg({text,draft:text,editing:!text});const value={text,saved:!!text};
    try{localStorage.setItem('mlc_regmsg_v1_'+uid,JSON.stringify(value))}catch(e){setToast({text:'Could not save the register message on this phone.'})}
    sb.from('app_settings').upsert({key:'register_message_'+uid,value}).then(({error})=>{if(error)setToast({text:'Register message saved on this phone only: '+(navigator.onLine?error.message:'no internet connection.')})})}
  useEffect(()=>{if(!uid)return;let ok=true;
    try{const v=JSON.parse(localStorage.getItem('mlc_regmsg_v1_'+uid)||'null');if(v&&typeof v.text==='string')setRegState({uid,text:v.text,draft:v.text,editing:!v.text})}catch(e){}
    sb.from('app_settings').select('value').eq('key','register_message_'+uid).maybeSingle().then(({data,error})=>{if(!ok||error)return;const v=data&&data.value;
      if(v&&typeof v.text==='string'){setRegState({uid,text:v.text,draft:v.text,editing:!v.text});try{localStorage.setItem('mlc_regmsg_v1_'+uid,JSON.stringify(v))}catch(e){}}});
    return()=>{ok=false}},[uid]);
  const[filt,setFilt]=useState('all');const[ncOnly,setNcOnly]=useState(false);const[famView,setFamView]=useState(false);
  /* Team-wide contacts (last 60 days) from tester_activity; needs supabase/team-contacts.sql for non-admin accounts */
  const[teamC,setTeamC]=useState({});const me=session&&session.user&&session.user.email?session.user.email.toLowerCase():'';
  useEffect(()=>{if(!uid)return;let ok=true;
    async function load(){const since=new Date(Date.now()-60*DAY).toISOString();let all=[];
      try{for(let f=0;f<60000;f+=1000){const{data,error}=await sb.from('tester_activity').select('user_email,action,member_id,created_at,detail').like('action','contact_%').not('member_id','is',null).gte('created_at',since).order('created_at',{ascending:false}).range(f,f+999);
          if(error||!ok)return;all=all.concat(data||[]);if(!data||data.length<1000)break}}catch(e){return}
      setTeamC(cur=>{const map={};all.forEach(e=>addTeam(map,e));Object.entries(cur).forEach(([k,l])=>l.forEach(c=>addTeam(map,{member_id:k,user_email:c.email,action:'contact_'+c.action,created_at:c.at,detail:c.family?'family':''})));return map})}
    load();
    const ch=sb.channel('mlc-team-contacts').on('postgres_changes',{event:'INSERT',schema:'public',table:'tester_activity'},pl=>{const e=pl.new;if(e&&String(e.action||'').startsWith('contact_')&&e.member_id!=null)setTeamC(cur=>addTeam({...cur},e))}).subscribe();
    const vis=()=>{if(document.visibilityState==='visible')load()};document.addEventListener('visibilitychange',vis);
    return()=>{ok=false;sb.removeChannel(ch);document.removeEventListener('visibilitychange',vis)}},[uid]);
  const famMap=useMemo(()=>{const f=new Map();raw.forEach(m=>{const k=houseKey(m);if(!k)return;if(!f.has(k))f.set(k,[]);f.get(k).push(m)});return f},[raw]);
  const todo=useMemo(()=>{const c={};raw.forEach(m=>{if(m.status==='not_registered')c[m.ward]=(c[m.ward]||0)+1});return c},[raw]);
  const ta=useRef(),ta2=useRef(),sr=useRef(),wsr=useRef();
  const wardCount=useMemo(()=>{const c={};raw.forEach(m=>{c[m.ward]=(c[m.ward]||0)+1});return c},[raw]);
  /* Navigation: every screen is a history entry with a depth (Home = 0), so the phone's Back button, back gesture, browser Back and swipe all agree */
  const[depth,setDepth]=useState(0);const depthRef=useRef(0);const[tab,setTab]=useState('home');const[anim,setAnim]=useState('');const[navIds,setNavIds]=useState([]);
  const listIds=useRef([]),stepRef=useRef({}),pageRef=useRef(),pendingTab=useRef(null),pendingScroll=useRef(null),navRef=useRef(),backRef=useRef(),lastBack=useRef(0),sw=useRef(null);
  useEffect(()=>{const snapshot={mlcApp:true,screen:'home',ward:'',selected:null,backScreen:'home',editRecord:null,depth:0,tab:'home'};window.history.replaceState(snapshot,'');
    const onPopState=e=>{const route=e.state;if(!route||!route.mlcApp)return;setScr(route.screen||'home');setWard(route.ward||'');setSel(route.selected||null);setBk(route.backScreen||'home');setEdit(route.editRecord||null);setMenu(false);
      setWq(route.wq||'');setLim(route.lim||150);setTab(route.tab||'home');depthRef.current=route.depth||0;setDepth(route.depth||0);setAnim(pendingTab.current?'fade':'back');pendingScroll.current=route.scrollY||0;
      if(pendingTab.current&&!(route.depth>0)){const t=pendingTab.current;pendingTab.current=null;if(t!=='home')navRef.current(t,{ward:'',selected:null,editRecord:null},{tab:t,anim:'fade'})}};
    window.addEventListener('popstate',onPopState);return()=>window.removeEventListener('popstate',onPopState)},[]);
  useEffect(()=>{if(pendingScroll.current!=null){const y=pendingScroll.current;pendingScroll.current=null;window.scrollTo(0,y)}});
  /* Android Back button and back gesture (needs @capacitor/app) */
  useEffect(()=>{const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;if(!A||!A.addListener)return;let h=null,gone=false;
    Promise.resolve(A.addListener('backButton',()=>backRef.current&&backRef.current())).then(x=>{if(gone){if(x&&x.remove)x.remove()}else h=x});
    return()=>{gone=true;if(h&&h.remove)h.remove()}},[]);
  useEffect(()=>{const t=setTimeout(()=>setBoot(false),1200);return()=>clearTimeout(t)},[]);
  useEffect(()=>{try{photo?localStorage.setItem('mlc_photo_v1',photo):localStorage.removeItem('mlc_photo_v1')}catch(e){}},[photo]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(null),9000);return()=>clearTimeout(t)}},[toast]);
  useEffect(()=>{idb.get('members').then(c=>{if(c&&c.length)setRaw(cur=>cur.length?cur:c);setCached(!!(c&&c.length))});sb.auth.getSession().then(({data})=>setSession(data.session||null)).catch(()=>setSession(null));
    const{data:l}=sb.auth.onAuthStateChange((event,x)=>{setSession(x);if(event==='SIGNED_IN'&&x&&x.user)writeActivity(x.user,'sign_in').then(({error})=>{if(error){console.error('Tester sign-in could not be recorded.',error);setActivityIssue(true)}else setActivityIssue(false)})});return()=>l.subscription.unsubscribe()},[]);
  useEffect(()=>{if(!uid){setMsgL({text:'',saved:false});setDraft('');setEditing(true);return}let ok=true;setSync('Updating...');
    const messageKey='mlc_msg_v2_'+uid;
    try{const local=localStorage.getItem(messageKey)||localStorage.getItem('mlc_msg_v1');if(local){const value=JSON.parse(local);if(ok&&value&&typeof value.text==='string'){setMsgL(value);setDraft(value.text);setEditing(!value.saved);localStorage.setItem(messageKey,JSON.stringify(value))}}}catch(e){if(ok)setToast({text:'Could not load your saved message from this phone.'})}
    fetchAll().then(l=>{if(!ok)return;setRaw(l);idb.set('members',l);setSync('')}).catch(()=>{if(ok)setSync('Offline. Showing saved data.')});
    sb.from('app_settings').select('value').eq('key','common_message_'+uid).maybeSingle().then(async({data,error})=>{if(!ok)return;if(error){setToast({text:'Could not load your common message: '+(navigator.onLine?error.message:'no internet connection.')});return}
      let value=data&&data.value;
      if(!value){const legacy=await sb.from('app_settings').select('value').eq('key','common_message').maybeSingle();if(!ok)return;
        if(legacy.error){setToast({text:'Could not load your previous common message: '+(navigator.onLine?legacy.error.message:'no internet connection.')});return}
        value=legacy.data&&legacy.data.value;
        if(value&&typeof value.text==='string'){const migrated=await sb.from('app_settings').upsert({key:'common_message_'+uid,value});if(ok&&migrated.error)setToast({text:'Could not create an account-specific copy of your previous message: '+migrated.error.message})}}
      if(!value||typeof value.text!=='string')return;setMsgL(value);setDraft(value.text);setEditing(!value.saved);
      try{localStorage.setItem(messageKey,JSON.stringify(value))}catch(e){setToast({text:'Could not cache your saved message on this phone.'})}});
    const ch=sb.channel('mlc-live').on('postgres_changes',{event:'*',schema:'public',table:'members'},p=>setRaw(l=>applyChange(l,p))).subscribe();
    return()=>{ok=false;sb.removeChannel(ch)}},[uid]);
  useEffect(()=>{if(!uid){setContactState({uid:null,statuses:{}});return}let ok=true;const prefix='contact_status_'+uid+'_';const localKey='mlc_contact_status_v1_'+uid;
    const addStatus=(statuses,id,action,value)=>{if(!id||!Object.prototype.hasOwnProperty.call(CONTACT_LABELS,action)||!value||typeof value.at!=='string')return;
      if(!statuses[id]||typeof statuses[id]!=='object')statuses[id]={};statuses[id][action]={at:value.at}};
    const normalizeStatuses=source=>{const statuses={};if(!source||typeof source!=='object')return statuses;
      for(const [id,value] of Object.entries(source)){if(value&&typeof value.action==='string')addStatus(statuses,id,value.action,value);
        else if(value&&typeof value==='object')for(const [action,status] of Object.entries(value))addStatus(statuses,id,action,status)}
      return statuses};
    try{const local=localStorage.getItem(localKey);if(local){const statuses=normalizeStatuses(JSON.parse(local));setContactState({uid,statuses})}}catch(e){setToast({text:'Could not load contact statuses from this phone.'})}
    sb.from('app_settings').select('key,value').like('key',prefix+'%').then(({data,error})=>{if(!ok)return;if(error){setToast({text:'Could not load contact statuses: '+(navigator.onLine?error.message:'no internet connection.')});return}
      const loaded={};for(const row of data||[]){const remainder=row.key.slice(prefix.length),match=remainder.match(/_(call|sms|whatsapp)$/),value=row.value;
        if(match)addStatus(loaded,remainder.slice(0,-match[0].length),match[1],value);
        else if(value)addStatus(loaded,remainder,value.action,value)}
      setContactState(current=>{const statuses={...loaded};
        if(current.uid===uid)for(const [id,actions] of Object.entries(normalizeStatuses(current.statuses))){for(const [action,value] of Object.entries(actions)){const stored=statuses[id]&&statuses[id][action];if(!stored||Date.parse(value.at)>Date.parse(stored.at))addStatus(statuses,id,action,value)}}
        try{localStorage.setItem(localKey,JSON.stringify(statuses))}catch(e){setToast({text:'Could not cache contact statuses on this phone.'})}
        return{uid,statuses}})});
    return()=>{ok=false}},[uid]);
  useEffect(()=>{if(!raw.length)return;const t=setTimeout(()=>idb.set('members',raw),3000);return()=>clearTimeout(t)},[raw]);
  const navigate=(screen,options={},how={})=>{const now=window.history.state||{};
    if(!how.replace)window.history.replaceState({...now,scrollY:window.scrollY,lim,wq},'');
    const d=how.replace?depthRef.current:depthRef.current+1,t=how.tab||tab;
    const next={mlcApp:true,screen,ward:options.ward!==undefined?options.ward:ward,selected:options.selected!==undefined?options.selected:null,backScreen:options.backScreen||bk,editRecord:options.editRecord||null,depth:d,tab:t};
    if(how.replace)window.history.replaceState(next,'');else window.history.pushState(next,'');
    depthRef.current=d;setDepth(d);setTab(t);setAnim(how.anim||'fwd');setScr(next.screen);setWard(next.ward);setSel(next.selected);setBk(next.backScreen);setEdit(next.editRecord);
    setMenu(false);setWq('');setLim(150);pendingScroll.current=null;window.scrollTo(0,0)};
  navRef.current=navigate;
  const go=(s,w)=>navigate(s,{ward:w!==undefined?w:ward,selected:null,editRecord:null});
  /* Bottom tabs sit one step above Home, so Back from any tab returns to Home */
  const goTab=t=>{setMenu(false);if(t===scr&&depthRef.current<=1){window.scrollTo({top:0,behavior:'smooth'});return}
    if(depthRef.current===0){if(t!=='home')navigate(t,{ward:'',selected:null,editRecord:null},{tab:t,anim:'fade'});return}
    pendingTab.current=t;window.history.go(-depthRef.current)};
  const backToPrevious=()=>{if(depthRef.current>0)window.history.back();else if(scr!=='home')navigate('home',{ward:'',selected:null,editRecord:null},{replace:true,tab:'home',anim:'back'})};
  const open=m=>{setNavIds(listIds.current.includes(m.id)?listIds.current.slice():[m.id]);navigate('detail',{selected:m.id,backScreen:scr,editRecord:null})};
  const stepMember=(id,dir)=>navigate('detail',{selected:id,backScreen:bk,editRecord:null},{replace:true,anim:dir});
  backRef.current=()=>{if(menu){setMenu(false);return}if(depthRef.current>0||scr!=='home'){backToPrevious();return}
    const now=Date.now();if(now-lastBack.current<2000){const A=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;if(A&&A.exitApp)A.exitApp();return}
    lastBack.current=now;setToast({text:'Press back again to exit'})};
  /* Swipe: from the left edge = Back; on a member page, left/right = next/previous member */
  function tStart(e){if(e.touches.length!==1){sw.current=null;return}const t=e.touches[0];sw.current={x:t.clientX,y:t.clientY,t:Date.now(),edge:t.clientX<30&&(depthRef.current>0||scr!=='home'),dx:0,lock:null}}
  function tMove(e){const s=sw.current;if(!s)return;const t=e.touches[0];const dx=t.clientX-s.x,dy=t.clientY-s.y;
    if(s.lock===null&&(Math.abs(dx)>12||Math.abs(dy)>12))s.lock=Math.abs(dx)>Math.abs(dy)*1.4?'x':'y';
    if(s.lock!=='x')return;s.dx=dx;const el=pageRef.current;if(!el)return;
    if(s.edge){if(dx>0){el.style.transition='none';el.style.transform=`translateX(${dx}px)`;el.style.opacity=String(1-Math.min(dx/700,.35))}}
    else if(scr==='detail'){const ok=dx<0?stepRef.current.nextId:stepRef.current.prevId;el.style.transition='none';el.style.transform=`translateX(${dx*(ok?.5:.12)}px)`}}
  function tEnd(){const s=sw.current;sw.current=null;const el=pageRef.current;if(!s||!el||s.lock!=='x')return;const dx=s.dx,fast=Math.abs(dx)/Math.max(1,Date.now()-s.t)>.5;
    const reset=()=>{el.style.transition='transform .22s ease, opacity .22s';el.style.transform='';el.style.opacity=''};
    if(s.edge){if(dx>110||(fast&&dx>50)){el.style.transition='transform .15s ease-out, opacity .15s';el.style.transform='translateX(60%)';el.style.opacity='0';setTimeout(backToPrevious,130)}else reset();return}
    if(scr==='detail'&&(Math.abs(dx)>80||(fast&&Math.abs(dx)>45))){const id=dx<0?stepRef.current.nextId:stepRef.current.prevId;if(id){stepMember(id,dx<0?'next':'prev');return}}
    reset()}
  const pageKey=scr+'|'+ward+'|'+(sel||'');
  const cur=members.find(m=>m.id===sel);
  const saved=msg.saved?msg.text:'';
  function insertInto(ref,text,set,k){const el=ref.current;const tag='{'+k+'}';if(!el){set(text+tag);return}const a=el.selectionStart,b=el.selectionEnd;set(text.slice(0,a)+tag+text.slice(b));setTimeout(()=>{el.focus();el.selectionStart=el.selectionEnd=a+tag.length},0)}
  const insert=k=>insertInto(ta,draft,setDraft,k);
  function recordContact(action,m,opts={}){if(!uid)return;const value={at:new Date().toISOString()};const localKey='mlc_contact_status_v1_'+uid;
    logActivity('contact_'+action,1,{...actInfo(m),...(opts.family?{detail:'family'}:{})});
    setTeamC(cur=>addTeam({...cur},{member_id:m.id,user_email:me,action:'contact_'+action,created_at:value.at,detail:opts.family?'family':''}));
    setContactState(current=>{const statuses={...(current.uid===uid?current.statuses:{})};statuses[m.id]={...(statuses[m.id]||{}),[action]:value};
      try{localStorage.setItem(localKey,JSON.stringify(statuses))}catch(e){setToast({text:'Could not cache this contact status on your phone.'})}return{uid,statuses}});
    const key='contact_status_'+uid+'_'+m.id+'_'+action;const writes=contactWriteQueues.current;const previous=writes.get(key)||Promise.resolve();
    const write=previous.then(async()=>{const{error}=await sb.from('app_settings').upsert({key,value});if(error)setToast({text:'Contact status saved on this phone only: '+(navigator.onLine?error.message:'no internet connection.')})})
      .catch(error=>setToast({text:'Could not sync contact status: '+(navigator.onLine?error.message:'no internet connection.')}));
    writes.set(key,write);write.then(()=>{if(writes.get(key)===write)writes.delete(key)})}
  /* Not-registered members always get the register message, never the common one */
  const msgFor=m=>m.status==='not_registered'?reg.text:saved;
  const notify=(m,note)=>setToast({text:fill(msgFor(m),m)||(m.status==='not_registered'?'(No "please register" message saved. The chat will open without text.)':'(No common message saved. The chat will open without text.)'),to:m.name,note});
  async function onWa(e,m){
    recordContact('whatsapp',m);
    const text=fill(msgFor(m),m);const url=`https://wa.me/${waNum(m.phone)}?text=${encodeURIComponent(text)}`;
    const nat=window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()&&window.Capacitor.Plugins&&window.Capacitor.Plugins.WaShare;
    if(nat){e.preventDefault();try{await nat.send({phone:waNum(m.phone),text,image:photo?photo.split(',')[1]:'',mime:'image/jpeg'});
        notify(m,photo?'Choose WhatsApp or WhatsApp Business, review the photo and message, then send it yourself.':'Choose WhatsApp or WhatsApp Business, review the message, then send it yourself.');return}
      catch(x){if(String((x&&x.message)||x).includes('WHATSAPP_NOT_INSTALLED')){setToast({text:'WhatsApp is not installed on this phone.'});return}
        console.error('Could not open WhatsApp share target.',x);window.open(url,'_blank','noopener');
        notify(m,'Could not open the WhatsApp app chooser. WhatsApp opened in your browser instead. Review the message, then send it yourself.');return}}
    if(!photo){notify(m,'Opening WhatsApp. Review the message, then send it yourself.');return}
    try{const b=await(await fetch(photo)).blob();const f=new File([b],'photo.'+(b.type.split('/')[1]||'jpg'),{type:b.type});
      if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],text});notify(m,'Choose WhatsApp in the share sheet and pick the contact. Nothing is sent automatically.');return}}catch(x){}
    window.open(url,'_blank','noopener');notify(m,'The photo could not be attached from here. WhatsApp opened with the text only. Attach the photo yourself in the chat.')}
  const onSms=(e,m)=>{recordContact('sms',m);notify(m,'Opening your SMS app with the text filled in.')};
  const onCall=m=>recordContact('call',m);
  const markFamily=list=>{list.forEach(x=>recordContact('call',x,{family:true}));setToast({text:'Marked '+list.length+(list.length>1?' family members':' family member')+' as contacted.'})};
  /* Everyone's contacts for a member, plus this phone's own ticks in case they have not synced yet */
  const teamFor=m=>{const l=(teamC[m.id]||[]).slice();const own=contactStatuses[m.id];
    if(own&&me)Object.entries(own).forEach(([a,v])=>{if(v&&v.at&&!l.some(c=>c.email===me&&c.action===a&&Math.abs(Date.parse(c.at)-Date.parse(v.at))<15000))l.push({email:me,action:a,at:v.at})});
    return l.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))};
  const familyOf=m=>{const k=houseKey(m);return k&&famMap.get(k)||[m]};
  function pick(e){const f=e.target.files[0];e.target.value='';if(!f)return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,1280/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);setPhoto(c.toDataURL('image/jpeg',.85))};im.onerror=()=>setPhoto(r.result);im.src=r.result};r.readAsDataURL(f)}
  function mic(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){setToast({text:'Voice search is not supported on this device.'});return}const r=new R();r.lang='en-IN';r.onresult=e=>setQ(e.results[0][0].transcript);r.start()}
  async function save(m){const ex=members.some(x=>x.id===m.id);
    const{data,error}=await(ex?sb.from('members').update({...toRow(m),updated_at:new Date().toISOString()}).eq('id',m.id):sb.from('members').insert(toRow(m))).select().single();
    if(error){setToast({text:'Could not save: '+(navigator.onLine?error.message:'no internet connection.')});return}
    const nm=fromRow(data);setRaw(l=>ex?l.map(x=>x.id===nm.id?nm:x):[nm,...l.filter(x=>x.id!==nm.id)]);await logActivity(ex?'member_edit':'member_add',1,actInfo(nm));setEdit(null);setToast({text:(ex?'Updated ':'Added ')+nm.name+' in '+LBL(nm.ward)+'.'});backToPrevious()}
  const common={msgFor,onWa,onSms,onCall,onOpen:open};
  const card=(m,sw)=>{const tl=teamFor(m);return html`<${MemberCard} key=${m.id} m=${m} showWard=${sw} contactStatus=${statusOf(tl)} team=${tl} me=${me} ...${common}/>`};

  if(boot||session===undefined||cached===null)return noImg?html`<div className="splash"><img className="sp-photo" src=${ASSET_BASE+'icons/splash.png'} alt="" onError=${e=>{e.target.style.display='none'}}/><h1>MLC<br/>WARD-WISE LIST</h1><div className="dv"><i></i><b></b><i></i></div><p>Shri Kancharla Bhupal Reddy</p><small>Nalgonda</small><div className="spin" role="status" aria-label="Loading"></div><${Sky}/></div>`:html`<div className="splash-full"><img src=${ASSET_BASE+'icons/splash.png'} alt="MLC Ward-wise List" onError=${()=>setNoImg(true)}/></div>`;
  if(!session&&!(cached&&!navigator.onLine))return html`<${Login}/>`;
  const hits=q.trim()?searchList(members,q):[];
  const found=searchList(scr==='ward'?members.filter(m=>m.ward===ward):members,wq);
  const list0=filt==='all'?found:found.filter(m=>(m.status||'')===filt);
  const list=ncOnly?list0.filter(m=>!teamFor(m).length):list0;
  const groups=[];if(famView&&(scr==='ward'||scr==='all')){const gi=new Map();list.forEach(m=>{const k=houseKey(m)||('id:'+m.id);let g=gi.get(k);if(!g){g={k,members:[]};gi.set(k,g);groups.push(g)}g.members.push(m)})}
  listIds.current=scr==='home'?hits.slice(0,100).map(m=>m.id):(scr==='ward'||scr==='all')?list.map(m=>m.id):listIds.current;
  const sample0=SAMPLE0,pv=fill(draft,sample0),unk=unknown(draft);
  const isAdmin=!!(session&&session.user&&(session.user.email||'').toLowerCase()===ADMIN_EMAIL);
  const nNot=Object.values(todo).reduce((a,b)=>a+b,0),nContacted=Math.max(Object.keys(teamC).length,Object.keys(contactStatuses).length);
  const idx=scr==='detail'&&cur?navIds.indexOf(cur.id):-1;
  const prevId=idx>0?navIds[idx-1]:null,nextId=idx>=0&&idx<navIds.length-1?navIds[idx+1]:null;
  stepRef.current={prevId,nextId};
  let body;
  if(scr==='home')body=html`<div className="pad">
    <section className="hero"><p className="hi">Namaste 🙏</p><h1>Ward-wise outreach</h1>
     <div className="stats"><button className="stat" onClick=${()=>{setFilt('all');goTab('all')}}><b>${fmt(members.length)}</b><small>Members</small></button>
      <button className="stat warn" onClick=${()=>{setFilt('not_registered');goTab('all')}}><b>${fmt(nNot)}</b><small>Not registered</small></button>
      <div className="stat"><b>${fmt(nContacted)}</b><small>Contacted by team</small></div></div></section>
    <${SearchBar} inputRef=${sr} value=${q} onChange=${setQ} ph="Search name, street, house, phone..." onMic=${mic}/>
    ${q.trim()?(hits.length?html`${hits.length>100&&html`<p className="count">Showing the first 100 of ${fmt(hits.length)} matches. Type more to narrow down.</p>`}<div className="results">${hits.slice(0,100).map(m=>html`<button key=${m.id} className="res" onClick=${()=>open(m)}><${Avatar} name=${m.name}/><span className="rt"><b>${m.name}</b><small>${[relText(m),m.street,m.phone].filter(Boolean).join(' · ')}</small></span><span className="rb"><${WardBadge} w=${m.ward}/><${StatusBadge} s=${m.status}/></span><span className="chev"><${Icon} n="fwd" s=${18}/></span></button>`)}</div>`:html`<div className="empty">No members found for “${q.trim()}”.</div>`)
     :html`${isAdmin&&html`<button className="nudge rep" onClick=${()=>goTab('reports')}><span className="ii"><${Icon} n="chart" s=${18}/></span><span><b>Today's report</b><small>Contacts, team work and ward progress</small></span><span className="chev"><${Icon} n="fwd" s=${18}/></span></button>`}${!saved&&!reg.text&&html`<button className="nudge" onClick=${()=>goTab('messages')}><span className="ii"><${Icon} n="msg" s=${18}/></span><span><b>Set up your messages</b><small>Write the common and "please register" messages before you start.</small></span></button>`}
      <div className="shead"><h3>Wards</h3>${nNot>0&&html`<small><span className="dotw"></span>Not registered</small>`}</div>
      <div className="grid">${WARDS.map(w=>html`<${WardTile} key=${w} w=${w} total=${wardCount[w]} todo=${todo[w]} onClick=${()=>go('ward',w)}/>`)}<${WardTile} w="mixed" total=${wardCount.mixed} todo=${todo.mixed} onClick=${()=>go('ward','mixed')}/></div>`}</div>`;
  else if(scr==='ward'||scr==='all')body=html`<div className="pad"><${SearchBar} inputRef=${wsr} value=${wq} onChange=${v=>{setWq(v);setLim(150)}} ph=${scr==='ward'?'Search in '+LBL(ward)+'...':'Search all members...'}/><${StatusTabs} list=${found} value=${filt} onChange=${v=>{setFilt(v);setLim(150)}}/>
    <div className="ftools"><button className=${'chipt'+(ncOnly?' on':'')} aria-pressed=${ncOnly} onClick=${()=>{setNcOnly(!ncOnly);setLim(150)}}><${Icon} n="phone" s=${14} w=${2.4}/>Not contacted only</button>
     <div className="seg2" role="group" aria-label="View"><button className=${famView?'':'on'} aria-pressed=${!famView} onClick=${()=>{setFamView(false);setLim(150)}}>People</button><button className=${famView?'on':''} aria-pressed=${famView} onClick=${()=>{setFamView(true);setLim(150)}}>Families</button></div></div>
    <p className="count">${fmt(list.length)} ${filt==='all'?'members':(STATUS[filt]?STATUS[filt].label.toLowerCase():'with unknown status')}${ncOnly?' not contacted yet':''}${famView?' in '+fmt(groups.length)+' families':''}</p>
    ${!list.length?html`<div className="empty">${scr==='ward'&&!members.some(m=>m.ward===ward)?LBL(ward)+' has no records yet. Tap + to add the first member.':ncOnly?'Everyone here has been contacted.':'No members found.'}</div>`
     :famView?html`<div className="member-grid">${groups.slice(0,lim).map(g=>html`<${FamilyCard} key=${g.k} g=${g} teamFor=${teamFor} me=${me} onOpen=${open} onMarkFamily=${markFamily} onCall=${onCall}/>`)}</div>`
     :html`<div className="member-grid">${list.slice(0,lim).map(m=>card(m,scr==='all'))}</div>`}
    ${(famView?groups.length:list.length)>lim&&html`<button className="btn more" onClick=${()=>setLim(lim+150)}>Show more (${fmt((famView?groups.length:list.length)-lim)} left)</button>`}</div>`;
  else if(scr==='detail'&&cur)body=html`<${Detail} m=${cur} ...${common} onStatus=${setStatus} onPolling=${savePolling} contactStatus=${statusOf(teamFor(cur))} team=${teamFor(cur)} me=${me} family=${familyOf(cur)} teamFor=${teamFor} onMarkFamily=${markFamily} pos=${idx>=0&&navIds.length>1?[idx+1,navIds.length]:null} onPrev=${prevId?()=>stepMember(prevId,'prev'):null} onNext=${nextId?()=>stepMember(nextId,'next'):null}/>`;
  else if(scr==='detail')body=html`<div className="pad"><div className="empty">This member is no longer in the list.</div></div>`;
  else if(scr==='form')body=html`<${MemberForm} init=${edit||{ward:ward?ward:'',name:'',relType:'F',relName:'',house:'',street:'',phone:'',village:'Nalgonda',status:''}} members=${members} onSave=${save} onCancel=${backToPrevious}/>`;
  else if(scr==='messages')body=html`<div className="pad">
    <div className="card"><div className="ch"><span className="ci"><${Icon} n="msg" s=${20}/></span><div><h3>Common message</h3><p className="mut">Sent to everyone who is not marked Not registered. Saved for your account.</p></div></div>
     ${editing?html`<textarea className="common-message-editor" ref=${ta} value=${draft} onChange=${e=>setDraft(e.target.value)} placeholder="Type your message here..."/>
      <div className="chips">${KEYS.map(k=>html`<button key=${k} className="chip" onClick=${()=>insert(k)}>{${k}}</button>`)}</div>
      <div className="row"><button className="btn fill" onClick=${()=>{setMsg({text:draft,saved:true});setEditing(false);setToast({text:'Common message saved.'})}}>Save</button><button className="btn" onClick=${()=>setDraft('')}>Clear</button></div>`
     :html`<div className="row"><button className="btn" onClick=${()=>{setDraft(msg.text);setEditing(true)}}><${Icon} n="edit" s=${16}/>Edit</button><button className="btn danger" onClick=${()=>{setMsg({text:'',saved:false});setDraft('');setEditing(true)}}><${Icon} n="trash" s=${16}/>Clear</button></div>`}
     <p className="plabel">Preview for ${sample0.name}</p><div className="prev">${(editing?pv:fill(msg.text,sample0))||'Nothing to preview yet.'}</div>
     ${editing&&unk.length>0&&html`<p className="err">Unknown placeholder${unk.length>1?'s':''}: ${unk.map(u=>'{'+u+'}').join(', ')}. They will be sent as typed.</p>`}</div>
    <div className="card regmsg"><div className="ch"><span className="ci"><${Icon} n="alert" s=${20}/></span><div><h3>"Please register" message</h3><p className="mut">Sent automatically to members marked <b>Not registered</b>.</p></div></div>
     ${reg.editing?html`<textarea ref=${ta2} value=${reg.draft} onChange=${e=>setReg({draft:e.target.value})} placeholder="e.g. Namaste {name} garu, your name is not in the new voter list. Please register before the last date..."/>
      <div className="chips">${KEYS.map(k=>html`<button key=${k} className="chip" onClick=${()=>insertInto(ta2,reg.draft,v=>setReg({draft:v}),k)}>{${k}}</button>`)}</div>
      <div className="row"><button className="btn fill ask" onClick=${()=>{saveReg(reg.draft.trim()?reg.draft:'');if(reg.draft.trim())setToast({text:'"Please register" message saved.'})}}>Save</button><button className="btn" onClick=${()=>setReg({draft:''})}>Clear</button></div>`
     :html`<div className="row"><button className="btn" onClick=${()=>setReg({draft:reg.text,editing:true})}><${Icon} n="edit" s=${16}/>Edit</button><button className="btn danger" onClick=${()=>saveReg('')}><${Icon} n="trash" s=${16}/>Clear</button></div>`}
     <p className="plabel">Preview for ${sample0.name}</p><div className="prev">${fill(reg.editing?reg.draft:reg.text,sample0)||'Nothing to preview yet.'}</div></div>
    <div className="card"><div className="ch"><span className="ci"><${Icon} n="image" s=${20}/></span><div><h3>WhatsApp photo</h3><p className="mut">Optional. Attached when you send on WhatsApp.</p></div></div>
     <div className="row">${photo&&html`<img className="thumb" src=${photo} alt="Selected photo"/>`}
     <label className="btn" style=${{cursor:'pointer'}}><${Icon} n="image" s=${16}/>${photo?'Replace photo':'Choose photo'}<input type="file" accept="image/*" onChange=${pick} hidden/></label>${photo&&html`<button className="btn danger" onClick=${()=>setPhoto('')}>Remove</button>`}</div></div></div>`;
  else if(scr==='reports'&&isAdmin)body=html`<${Reports} members=${members}/>`;
  else if(scr==='team'&&isAdmin)body=html`<${TeamAdmin} setToast=${setToast}/>`;
  else body=html`<${Settings} members=${members} addMany=${addMany} setStatusMany=${setStatusMany} onLogout=${logout} userEmail=${session&&session.user.email||''} activityIssue=${activityIssue} onReports=${()=>goTab('reports')} onTeam=${()=>goTab('team')}/>`;
  const title=scr==='home'?'MLC Ward-wise List':scr==='ward'?LBL(ward):scr==='all'?'All Members':scr==='detail'?(cur?cur.name:'Member'):scr==='form'?(edit?'Edit Member':'Add Member'):scr==='messages'?'Messages':scr==='reports'&&isAdmin?'Reports':scr==='team'&&isAdmin?'Team members':'Settings';
  const sub=scr==='home'?'Nalgonda':scr==='ward'?fmt(found.length)+' members'+(todo[ward]?' · '+todo[ward]+' not registered':''):scr==='all'?fmt(members.length)+' members':scr==='detail'&&cur?LBL(cur.ward):'';
  const items=scr==='ward'?[['plus','Add member here',()=>navigate('form',{selected:null,editRecord:null})]]:scr==='detail'&&cur?[['edit','Edit',()=>navigate('form',{selected:cur.id,editRecord:cur})],['trash','Delete',()=>{if(confirm('Delete '+cur.name+'?')){remove(cur.id).then(ok=>{if(ok)backToPrevious()})}},'danger']]:[];
  const menuEl=menu&&items.length>0&&html`<div className="menu" role="menu">${items.map(([i,l,f,c])=>html`<button key=${l} role="menuitem" className=${c||''} onClick=${()=>{setMenu(false);f()}}><${Icon} n=${i} s=${18}/>${l}</button>`)}</div>`;
  const back=depth>0||(scr!=='home')?backToPrevious:null;
  const tabOn=t=>tab===t;
  const NavBtn=(t,i,l)=>html`<button className=${tabOn(t)?'on':''} aria-current=${tabOn(t)?'page':undefined} onClick=${()=>goTab(t)}><span className="pill"><${Icon} n=${i} s=${21}/></span>${l}</button>`;
  return html`<div className="app"><${Head} title=${title} sub=${sub} onBack=${back} menuEl=${menuEl} more=${items.length?()=>setMenu(!menu):null}/>${sync&&html`<div className="sync">${sync}</div>`}
   <main key=${pageKey} ref=${pageRef} className=${'page '+anim} onTouchStart=${tStart} onTouchMove=${tMove} onTouchEnd=${tEnd} onTouchCancel=${tEnd}>${body}</main>
   ${toast&&html`<div className="toast" onClick=${()=>setToast(null)} role="status">${toast.to&&html`<b>Message for ${toast.to}:</b><br/>`}${toast.text}${toast.note&&html`<small>${toast.note}</small>`}</div>`}
   <nav>${NavBtn('home','home','Home')}${NavBtn('all','users','Members')}
    <button className="plus" aria-label="Add new member" onClick=${()=>navigate('form',{selected:null,editRecord:null})}><${Icon} n="plus" s=${26} w=${2.4}/></button>
    ${NavBtn('messages','msg','Messages')}${NavBtn('settings','gear','Settings')}</nav></div>`;
}
ReactDOM.createRoot(document.getElementById('root')).render(html`<${App}/>`);
