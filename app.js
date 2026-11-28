const {useState,useEffect,useRef,useMemo}=React; const html=htm.bind(React.createElement);
const ASSET_BASE=window.MLC_ASSET_BASE||'';
const ADMIN_EMAIL='ravulasrinivas994@gmail.com';
const ACTIVITY_LABELS={sign_in:'Signed in',member_add:'Added member(s)',member_edit:'Edited member',member_delete:'Deleted member',contact_call:'Call clicked',contact_sms:'SMS clicked',contact_whatsapp:'WhatsApp clicked'};

/* ============ DATA MODEL: {id, ward:'1'..'48'|'mixed', name, relType, relName, house, street, phone, village, age?, sample?} ============ */
const WARDS=Array.from({length:48},(_,i)=>String(i+1));
const LBL=w=>w==='mixed'?'Mixed Data':'Ward '+w;
const RELS={F:'Father',H:'Husband',M:'Mother',W:'Wife',O:'Other'};
/* Records: [ward, name, relType, relName, house, street, phone, village, age, reviewNote]. Ward 'mixed' = Mixed Data. Edit this list to update data. */
const sb=supabase.createClient(SUPA_URL,SUPA_KEY);
/* Voter status: 'registered' | 'not_registered' | '' (unknown). Needs supabase/voter-status.sql. */
const STATUS={not_registered:{label:'Not registered',icon:'⚠️'},registered:{label:'Registered',icon:'✅'}};
const normStatus=s=>{s=String(s||'').toLowerCase().replace(/[^a-z]/g,'');return /^(not|un|non)/.test(s)?'not_registered':/regist/.test(s)?'registered':''};
const fromRow=r=>({id:r.id,ward:r.ward,name:r.name,relType:r.rel_type||'',relName:r.rel_name||'',house:r.house||'',street:r.street||'',phone:r.phone||'',village:r.village||'',age:r.age||'',review:r.review||'',status:r.status||'',statusCol:'status' in r});
/* status is only sent once the column exists (or a status is being set), so saving still works before the SQL is run */
const toRow=m=>({ward:m.ward,name:m.name,rel_type:m.relType||'',rel_name:m.relName||'',house:m.house||'',street:m.street||'',phone:m.phone||'',village:m.village||'',age:m.age||'',review:m.review||'',...((m.status||m.statusCol)?{status:m.status||''}:{})});
const idb=(()=>{const open=()=>new Promise((res,rej)=>{const r=indexedDB.open('mlc',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
 return{get:async k=>{try{const d=await open();return await new Promise(res=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})}catch(e){return null}},
  set:async(k,v)=>{try{const d=await open();await new Promise(res=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=res})}catch(e){}}}})();
async function writeActivity(user,action,count){if(!user||!user.id||!user.email)return{error:new Error('A signed-in user is required to record activity.')};
  try{return await sb.from('tester_activity').insert({user_id:user.id,user_email:user.email.toLowerCase(),action,record_count:count||1})}
  catch(error){return{error}}}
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
const hay=m=>m._h||(m._h=[m.name,m.relType,RELS[m.relType],m.relName,m.house,m.street,m.phone,m.village,m.review?'review '+m.review:'',STATUS[m.status]?STATUS[m.status].label:'',LBL(m.ward)].join(' ').toLowerCase());
const sameMember=(x,m)=>x.id!==m.id&&x.ward===m.ward&&x.name.trim().toLowerCase()===m.name.trim().toLowerCase()&&((m.phone&&x.phone===m.phone)||(m.house&&(x.house||'').toLowerCase()===m.house.toLowerCase())||(!m.phone&&!m.house));
const isDup=(list,m)=>list.some(x=>sameMember(x,m));
/* Fast duplicate lookup for big imports: index by ward + name */
const dupIndex=list=>{const ix=new Map();const k=m=>m.ward+'|'+m.name.trim().toLowerCase();const add=m=>{const key=k(m);if(!ix.has(key))ix.set(key,[]);ix.get(key).push(m)};list.forEach(add);return{add,find:m=>(ix.get(k(m))||[]).find(x=>sameMember(x,m))}};
function parseCSV(t){const rows=[];let r=[],c='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch=='"'){if(t[i+1]=='"'){c+='"';i++}else q=false}else c+=ch}else if(ch=='"')q=true;else if(ch==','){r.push(c);c=''}else if(ch=='\n'||ch=='\r'){if(ch=='\r'&&t[i+1]=='\n')i++;r.push(c);rows.push(r);r=[];c=''}else c+=ch}if(c||r.length){r.push(c);rows.push(r)}return rows.filter(x=>x.some(y=>y.trim()))}
const HM={ward:'ward',name:'name',reltype:'relType',relationtype:'relType',relname:'relName',relationname:'relName',houseno:'house',house:'house',housenumber:'house',address:'house',street:'street',streetarea:'street',area:'street',phone:'phone',mobile:'phone',phonenumber:'phone',village:'village',villagetown:'village',town:'village',age:'age',status:'status',voterstatus:'status',registration:'status',registered:'status'};
const csvOut=l=>['ward,name,relType,relName,house,street,phone,village,age,status'].concat(l.map(m=>[m.ward,m.name,m.relType,m.relName,m.house,m.street,m.phone,m.village,m.age||'',m.status||''].map(x=>'"'+String(x||'').replace(/"/g,'""')+'"').join(','))).join('\n');

/* ============ COMPONENTS ============ */
const Head=({title,onBack,onMenu,right,more,menuEl})=>html`<header>${onBack?html`<button onClick=${onBack} aria-label="Back">←</button>`:html`<button onClick=${onMenu} aria-label="Settings">☰</button>`}<span style=${{flex:1}}>${title}</span>${right}${more&&html`<button onClick=${more} aria-label="More">⋮</button>`}${menuEl}</header>`;
const SearchBar=({value,onChange,ph,inputRef,onMic})=>html`<div className="sb"><span className="sbi">🔍</span><input ref=${inputRef} type="search" value=${value} onChange=${e=>onChange(e.target.value)} placeholder=${ph} aria-label=${ph}/>${onMic&&html`<button className="mic" onClick=${onMic} aria-label="Voice search">🎤</button>`}</div>`;
const WardBadge=({w})=>html`<span className=${'badge'+(w==='mixed'?' mx':'')}>${LBL(w)}</span>`;
const WardTile=({w,onClick,todo})=>html`<button className=${'tile'+(w==='mixed'?' mix':'')} onClick=${onClick}>${w==='mixed'?html`<b>Mixed<br/>Data</b>`:html`<b>${w}</b><small>Ward</small>`}${todo>0&&html`<span className="todo" title=${todo+' not registered'}>⚠️ ${todo}</span>`}</button>`;
const StatusBadge=({s})=>STATUS[s]?html`<span className=${'sbadge '+s}>${STATUS[s].icon} ${STATUS[s].label}</span>`:null;
/* Filter tabs for a member list: All / Not registered / Registered / Unknown, with counts */
function StatusTabs({list,value,onChange}){const n={all:list.length,not_registered:0,registered:0,'':0};list.forEach(m=>{n[m.status||'']++});
  const tabs=[['all','All'],['not_registered','⚠️ Not registered'],['registered','✅ Registered'],['','Unknown']].filter(([k])=>k==='all'||n[k]>0||value===k);
  if(tabs.length<2)return null;
  return html`<div className="tabs" role="tablist">${tabs.map(([k,l])=>html`<button key=${k||'unknown'} role="tab" aria-selected=${value===k} className=${'tab '+(k||'unknown')+(value===k?' on':'')} onClick=${()=>onChange(k)}>${l} <b>${n[k]}</b></button>`)}</div>`}
const CONTACT_LABELS={call:'Call',sms:'SMS',whatsapp:'WhatsApp'};
const CONTACT_SHORT={call:'Call',sms:'SMS',whatsapp:'WA'};
function ContactStatus({statuses}){return html`<span className="contact-statuses" aria-label="Contact status">${Object.entries(CONTACT_SHORT).map(([action,label])=>{const status=statuses&&statuses[action];return html`<span key=${action} className=${'contact-mark'+(status?' done':'')} title=${status?`${CONTACT_LABELS[action]} clicked ${new Date(status.at).toLocaleString()}`:`${CONTACT_LABELS[action]} not clicked`} aria-label=${status?`${CONTACT_LABELS[action]} clicked`:`${CONTACT_LABELS[action]} not clicked`}>${label}${status?' ✓':''}</span>`})}</span>`}
function Field({label,req,err,children}){return html`<label className="f"><span>${label}${req?' *':''}</span>${children}${err&&html`<em>${err}</em>`}</label>`}
const rows=m=>[['Relation',relText(m)],['Address',m.house],['Street/Area',m.street],['Village/Town',m.village],['Age',m.age],['Phone',m.phone],['To check',m.review]].filter(r=>r[1]);
function Acts({m,msgFor,onWa,onSms,onCall,big}){const has=validPhone(m.phone);const body=encodeURIComponent(fill(msgFor(m),m));const ask=m.status==='not_registered';
  return html`<div className=${'acts'+(big?' big':'')}><a className=${'btn fill'+(ask?' ask':'')+(has?'':' off')} href=${has?`https://wa.me/${waNum(m.phone)}?text=${body}`:undefined} target="_blank" rel="noopener" onClick=${e=>has&&onWa(e,m)}>💬 ${ask?(big?'WhatsApp: ask to register':'Ask to register'):'WhatsApp'}</a>
   <a className=${'btn'+(has?'':' off')} href=${has?`sms:${ten(m.phone)}?body=${body}`:undefined} onClick=${e=>has&&onSms(e,m)}>✉ SMS</a>
   <a className=${'btn'+(has?'':' off')} href=${has?`tel:${ten(m.phone)}`:undefined} onClick=${()=>has&&onCall(m)}>📞 Call</a></div>`}
const MemberCard=({m,showWard,onOpen,contactStatus,...p})=>html`<div className=${'mem'+(m.status?' st-'+m.status:'')}><h4 onClick=${()=>onOpen(m)}><span>${m.name}${m.status&&html`<br/><${StatusBadge} s=${m.status}/>`}</span><span className="mem-head-meta"><${ContactStatus} statuses=${contactStatus}/><span className="row" style=${{flex:'none'}}>${m.review&&html`<span className="badge sm">REVIEW</span>`}${showWard&&html`<${WardBadge} w=${m.ward}/>`}</span></span></h4>
  <div className="kv" onClick=${()=>onOpen(m)}>${rows(m).map(([k,v])=>html`<${React.Fragment} key=${k}><span>${k}</span><span>: ${v}</span><//>`)}</div><${Acts} m=${m} ...${p}/></div>`;
function Detail({m,onStatus,...p}){const ic={Relation:'👪',Address:'🏠','Street/Area':'📍','Village/Town':'🏘',Age:'🎂',Phone:'📞','To check':'⚠️'};
  return html`<div className="pad"><div className="dcard"><div className="detail-status"><${ContactStatus} statuses=${p.contactStatus}/></div><div className="avatar">👤</div><h2>${m.name}</h2><div className="brow"><${WardBadge} w=${m.ward}/><${StatusBadge} s=${m.status}/></div>
   <div className="stbtns" role="group" aria-label="Voter status"><span className="mut">Voter status:</span>${Object.entries(STATUS).map(([k,v])=>html`<button key=${k} className=${'btn '+k+'-btn'+(m.status===k?' on':'')} aria-pressed=${m.status===k} onClick=${()=>onStatus(m,m.status===k?'':k)}>${v.icon} ${v.label}</button>`)}</div>
   <div className="drows">${rows(m).map(([k,v])=>html`<div key=${k} className="drow"><span>${ic[k]}</span><span className="dk">${k}</span><span>: ${v}</span></div>`)}</div></div><${Acts} big m=${m} ...${p}/></div>`}
const Sky=()=>html`<svg className="sky" viewBox="0 0 400 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="#f7b6d2"><rect x="0" y="60" width="40" height="30"/><rect x="45" y="45" width="30" height="45"/><rect x="80" y="55" width="35" height="35"/><path d="M130 90V50a30 30 0 0 1 60 0v40z"/><rect x="140" y="20" width="6" height="30"/><rect x="174" y="20" width="6" height="30"/><rect x="200" y="50" width="35" height="40"/><rect x="240" y="35" width="28" height="55"/><rect x="272" y="58" width="40" height="32"/><path d="M320 90V60a22 22 0 0 1 44 0v30z"/><rect x="368" y="50" width="32" height="40"/></g></svg>`;

function Login(){
  const[em,setEm]=useState('');const[pw,setPw]=useState('');const[err,setErr]=useState('');const[busy,setBusy]=useState(false);
  async function go(){if(!em.trim()||!pw){setErr('Enter the email and password.');return}setBusy(true);setErr('');
    const{error}=await sb.auth.signInWithPassword({email:em.trim(),password:pw});setBusy(false);if(error)setErr(navigator.onLine?'Wrong email or password.':'No internet connection.')}
  return html`<div className="login"><div className="lcard"><div className="lbadge">MLC</div><h2>Ward-wise List</h2><p className="mut">Sign in with the team email and password.</p>
   <label className="f"><span>Email</span><input type="email" autoComplete="username" value=${em} onChange=${e=>setEm(e.target.value)}/></label>
   <label className="f"><span>Password</span><input type="password" autoComplete="current-password" value=${pw} onChange=${e=>setPw(e.target.value)} onKeyDown=${e=>{if(e.key==='Enter')go()}}/></label>
   ${err&&html`<p className="err" role="alert">${err}</p>`}<button className="btn fill" style=${{width:'100%'}} disabled=${busy} onClick=${go}>${busy?'Signing in...':'Sign in'}</button>
   <p className="mut activity-disclosure">Tester activity may be logged for ${ADMIN_EMAIL}: sign-ins, member changes, and Call/SMS/WhatsApp clicks. Passwords and message text are not recorded. The dashboard shows 30 days; stored records remain in Supabase until deleted.</p></div></div>`;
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
   <div className="row"><button className="btn" onClick=${onCancel}>Cancel</button><button className="btn fill" onClick=${submit}>Save Member</button></div></div>`;
}

function ActivityDashboard(){const[events,setEvents]=useState([]);const[error,setError]=useState('');const[busy,setBusy]=useState(false);
  async function refresh(){setBusy(true);setError('');const since=new Date(Date.now()-30*24*60*60*1000).toISOString();
    try{const{data,error}=await sb.from('tester_activity').select('user_email,action,record_count,created_at').gte('created_at',since).order('created_at',{ascending:false}).limit(2000);
      if(error){setError('Activity log is not ready or could not be loaded. Run supabase/activity-monitoring.sql in Supabase SQL Editor. '+error.message);setBusy(false);return}
      setEvents(data||[])}catch(error){setError('Could not load tester activity. Check your internet connection and try again. '+(error instanceof Error?error.message:String(error)))}finally{setBusy(false)}}
  useEffect(()=>{refresh()},[]);
  const summaries={};events.forEach(event=>{const email=event.user_email;if(!summaries[email])summaries[email]={email,latest:event.created_at,signIns:0,adds:0,edits:0,deletes:0,calls:0,sms:0,whatsapp:0};
    const summary=summaries[email];if(Date.parse(event.created_at)>Date.parse(summary.latest))summary.latest=event.created_at;
    if(event.action==='sign_in')summary.signIns++;
    else if(event.action==='member_add')summary.adds+=event.record_count||1;
    else if(event.action==='member_edit')summary.edits+=event.record_count||1;
    else if(event.action==='member_delete')summary.deletes+=event.record_count||1;
    else if(event.action==='contact_call')summary.calls++;
    else if(event.action==='contact_sms')summary.sms++;
    else if(event.action==='contact_whatsapp')summary.whatsapp++});
  const users=Object.values(summaries).sort((a,b)=>Date.parse(b.latest)-Date.parse(a.latest));
  return html`<div className="card"><div className="row activity-heading"><div><h3>Tester activity</h3><p className="mut">Last 30 days · action counts only</p></div><button className="btn" disabled=${busy} onClick=${refresh}>${busy?'Loading...':'Refresh'}</button></div>
    ${error&&html`<p className="err" role="alert">${error}</p>`}
    ${!error&&!events.length&&!busy&&html`<p className="mut">No activity recorded yet. New sign-ins and actions will appear here after setup.</p>`}
    ${users.length>0&&html`<div className="activity-table-wrap"><table className="activity-table"><thead><tr><th>Tester</th><th>Last activity</th><th>Sign-ins</th><th>Members added / edited / deleted</th><th>Call / SMS / WhatsApp clicks</th></tr></thead><tbody>${users.map(user=>html`<tr key=${user.email}><td>${user.email}</td><td>${new Date(user.latest).toLocaleString()}</td><td>${user.signIns}</td><td>${user.adds} / ${user.edits} / ${user.deletes}</td><td>${user.calls} / ${user.sms} / ${user.whatsapp}</td></tr>`)}</tbody></table></div>`}
    ${events.length>0&&html`<details className="activity-recent"><summary>Recent actions (${events.length}${events.length===2000?' shown':''})</summary><div className="activity-table-wrap"><table className="activity-table"><thead><tr><th>Time</th><th>Tester</th><th>Action</th><th>Count</th></tr></thead><tbody>${events.slice(0,100).map((event,i)=>html`<tr key=${event.user_email+event.created_at+i}><td>${new Date(event.created_at).toLocaleString()}</td><td>${event.user_email}</td><td>${ACTIVITY_LABELS[event.action]||event.action}</td><td>${event.record_count||1}</td></tr>`)}</tbody></table></div></details>`}
    <p className="mut">This audit records account email, timestamps, action type, and member counts only. It never records passwords, member names, or message text.</p>
  </div>`}

function Settings({members,addMany,setStatusMany,onLogout,userEmail,activityIssue}){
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
   <p className="mut">Tester activity may be logged for ${ADMIN_EMAIL}: sign-ins, member changes, and Call/SMS/WhatsApp button clicks. Passwords and message contents are never logged. The dashboard shows 30 days; stored records remain in Supabase until deleted.</p>
   <div className="row"><button className="btn" onClick=${onLogout}>Log out</button></div></div>
   ${userEmail&&userEmail.toLowerCase()===ADMIN_EMAIL&&html`<${ActivityDashboard}/>`}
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
  async function logActivity(action,count){if(!session||!session.user)return;const{error}=await writeActivity(session.user,action,count);
    if(error){console.error('Tester activity could not be recorded.',error);setActivityIssue(true)}else setActivityIssue(false)}
  /* Live updates may deliver the same rows first, so never add an id twice */
  const mergeRows=rows=>setRaw(l=>{const byId=new Map(rows.map(r=>[r.id,r]));const out=l.map(x=>byId.has(x.id)?byId.get(x.id):x);const seen=new Set(l.map(x=>x.id));return out.concat(rows.filter(r=>!seen.has(r.id)))});
  async function addMany(list,progress){for(let i=0;i<list.length;i+=500){const chunk=list.slice(i,i+500);const{data,error}=await sb.from('members').insert(chunk.map(toRow)).select();if(error)throw error;mergeRows(data.map(fromRow));await logActivity('member_add',chunk.length);if(progress)progress(Math.min(i+500,list.length))}}
  async function setStatusMany(ids,status){for(let i=0;i<ids.length;i+=200){const chunk=ids.slice(i,i+200);const{data,error}=await sb.from('members').update({status,updated_at:new Date().toISOString()}).in('id',chunk).select();if(error)throw error;mergeRows(data.map(fromRow));await logActivity('member_edit',chunk.length)}}
  async function setStatus(m,status){const{data,error}=await sb.from('members').update({status,updated_at:new Date().toISOString()}).eq('id',m.id).select().single();
    if(error){setToast({text:'Could not change the voter status: '+(navigator.onLine?(/status/.test(error.message)?'the status column is missing. Ask the administrator to run supabase/voter-status.sql.':error.message):'no internet connection.')});return}
    mergeRows([fromRow(data)]);await logActivity('member_edit');setToast({text:m.name+': '+(STATUS[status]?STATUS[status].label:'status cleared')+'.'})}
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
  const[filt,setFilt]=useState('all');
  const todo=useMemo(()=>{const c={};raw.forEach(m=>{if(m.status==='not_registered')c[m.ward]=(c[m.ward]||0)+1});return c},[raw]);
  const ta=useRef(),ta2=useRef(),sr=useRef(),wsr=useRef();
  useEffect(()=>{const snapshot={mlcApp:true,screen:'home',ward:'',selected:null,backScreen:'home',editRecord:null};window.history.replaceState(snapshot,'');
    const onPopState=e=>{const route=e.state;if(!route||!route.mlcApp)return;setScr(route.screen||'home');setWard(route.ward||'');setSel(route.selected||null);setBk(route.backScreen||'home');setEdit(route.editRecord||null);setMenu(false);setWq('');setLim(150);window.scrollTo(0,0)};
    window.addEventListener('popstate',onPopState);return()=>window.removeEventListener('popstate',onPopState)},[]);
  useEffect(()=>{const t=setTimeout(()=>setBoot(false),2200);return()=>clearTimeout(t)},[]);
  useEffect(()=>{try{photo?localStorage.setItem('mlc_photo_v1',photo):localStorage.removeItem('mlc_photo_v1')}catch(e){}},[photo]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(null),9000);return()=>clearTimeout(t)}},[toast]);
  useEffect(()=>{idb.get('members').then(c=>{if(c&&c.length)setRaw(c);setCached(!!(c&&c.length))});sb.auth.getSession().then(({data})=>setSession(data.session||null)).catch(()=>setSession(null));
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
  const navigate=(screen,options={})=>{const next={mlcApp:true,screen,ward:options.ward!==undefined?options.ward:ward,
      selected:options.selected!==undefined?options.selected:null,backScreen:options.backScreen||bk,editRecord:options.editRecord||null};
    window.history.pushState(next,'');setScr(next.screen);setWard(next.ward);setSel(next.selected);setBk(next.backScreen);setEdit(next.editRecord);
    setMenu(false);setWq('');setLim(150);window.scrollTo(0,0)};
  const go=(s,w)=>navigate(s,{ward:w!==undefined?w:ward,selected:null,editRecord:null});
  const backToPrevious=()=>{if(window.history.state&&window.history.state.mlcApp)window.history.back();else go('home')};
  const open=m=>navigate('detail',{selected:m.id,backScreen:scr,editRecord:null});
  const cur=members.find(m=>m.id===sel);
  const saved=msg.saved?msg.text:'';
  function insertInto(ref,text,set,k){const el=ref.current;const tag='{'+k+'}';if(!el){set(text+tag);return}const a=el.selectionStart,b=el.selectionEnd;set(text.slice(0,a)+tag+text.slice(b));setTimeout(()=>{el.focus();el.selectionStart=el.selectionEnd=a+tag.length},0)}
  const insert=k=>insertInto(ta,draft,setDraft,k);
  function recordContact(action,m){if(!uid)return;const value={at:new Date().toISOString()};const localKey='mlc_contact_status_v1_'+uid;
    logActivity('contact_'+action);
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
  function pick(e){const f=e.target.files[0];e.target.value='';if(!f)return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,1280/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);setPhoto(c.toDataURL('image/jpeg',.85))};im.onerror=()=>setPhoto(r.result);im.src=r.result};r.readAsDataURL(f)}
  function mic(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){setToast({text:'Voice search is not supported on this device.'});return}const r=new R();r.lang='en-IN';r.onresult=e=>setQ(e.results[0][0].transcript);r.start()}
  async function save(m){const ex=members.some(x=>x.id===m.id);
    const{data,error}=await(ex?sb.from('members').update({...toRow(m),updated_at:new Date().toISOString()}).eq('id',m.id):sb.from('members').insert(toRow(m))).select().single();
    if(error){setToast({text:'Could not save: '+(navigator.onLine?error.message:'no internet connection.')});return}
    const nm=fromRow(data);setRaw(l=>ex?l.map(x=>x.id===nm.id?nm:x):[nm,...l.filter(x=>x.id!==nm.id)]);await logActivity(ex?'member_edit':'member_add');setEdit(null);setToast({text:(ex?'Updated ':'Added ')+nm.name+' in '+LBL(nm.ward)+'.'});go('ward',nm.ward)}
  const common={msgFor,onWa,onSms,onCall,onOpen:open};
  const card=(m,sw)=>html`<${MemberCard} key=${m.id} m=${m} showWard=${sw} contactStatus=${contactStatuses[m.id]} ...${common}/>`;

  if(boot||session===undefined||cached===null)return noImg?html`<div className="splash"><img className="sp-photo" src=${ASSET_BASE+'icons/splash.png'} alt="" onError=${e=>{e.target.style.display='none'}}/><h1>MLC<br/>WARD-WISE LIST</h1><div className="dv"><i></i><b></b><i></i></div><p>Shri Kancharla Bhupal Reddy</p><small>Nalgonda</small><div className="spin" role="status" aria-label="Loading"></div><${Sky}/></div>`:html`<div className="splash-full"><img src=${ASSET_BASE+'icons/splash.png'} alt="MLC Ward-wise List" onError=${()=>setNoImg(true)}/></div>`;
  if(!session&&!(cached&&!navigator.onLine))return html`<${Login}/>`;
  const hits=q.trim()?members.filter(m=>hay(m).includes(q.trim().toLowerCase())):[];
  const found=scr==='ward'?members.filter(m=>m.ward===ward&&(!wq.trim()||hay(m).includes(wq.trim().toLowerCase()))):members.filter(m=>!wq.trim()||hay(m).includes(wq.trim().toLowerCase()));
  const list=filt==='all'?found:found.filter(m=>(m.status||'')===filt);
  const sample0=SAMPLE0,pv=fill(draft,sample0),unk=unknown(draft);
  let body;
  if(scr==='home')body=html`<div className="pad">
    <div className="card"><div className="ch"><span className="ci">💬</span><div><h3>Common Message</h3><p className="mut">Type a message to share with members. Use {name} for each member’s name. This message is saved separately for your account.</p></div></div>
     ${editing?html`<textarea className="common-message-editor" ref=${ta} value=${draft} onChange=${e=>setDraft(e.target.value)} placeholder="Type your message here..."/>
      <div className="chips">${KEYS.map(k=>html`<button key=${k} className="chip" onClick=${()=>insert(k)}>{${k}}</button>`)}</div>
      <div className="row"><button className="btn fill" onClick=${()=>{setMsg({text:draft,saved:true});setEditing(false)}}>Save</button><button className="btn" onClick=${()=>setDraft('')}>Clear</button></div>`
     :html`<div className="prev">${msg.text||'No message saved.'}</div><div className="row" style=${{marginTop:8}}><button className="btn" onClick=${()=>{setDraft(msg.text);setEditing(true)}}>Edit</button><button className="btn" onClick=${()=>{setMsg({text:'',saved:false});setDraft('');setEditing(true)}}>Clear</button></div>`}
     <p className="mut" style=${{marginTop:10,marginBottom:2}}>Preview for ${sample0.name}:</p><div className="prev">${(editing?pv:fill(msg.text,sample0))||'Nothing to preview yet.'}</div>
     ${editing&&unk.length>0&&html`<p className="mut" style=${{color:'#d11'}}>Unknown placeholder${unk.length>1?'s':''}: ${unk.map(u=>'{'+u+'}').join(', ')}. They will be sent as typed.</p>`}</div>
    <div className="card regmsg"><div className="ch"><span className="ci">⚠️</span><div><h3>"Please register" message</h3><p className="mut">Sent automatically when you tap WhatsApp or SMS for a member marked <b>Not registered</b>. Everyone else gets the Common Message above.</p></div></div>
     ${reg.editing?html`<textarea ref=${ta2} value=${reg.draft} onChange=${e=>setReg({draft:e.target.value})} placeholder="e.g. Namaste {name} garu, your name is not in the new voter list. Please register before the last date..."/>
      <div className="chips">${KEYS.map(k=>html`<button key=${k} className="chip" onClick=${()=>insertInto(ta2,reg.draft,v=>setReg({draft:v}),k)}>{${k}}</button>`)}</div>
      <div className="row"><button className="btn fill ask" onClick=${()=>saveReg(reg.draft.trim()?reg.draft:'')}>Save</button><button className="btn" onClick=${()=>setReg({draft:''})}>Clear</button></div>`
     :html`<div className="prev">${reg.text}</div><div className="row" style=${{marginTop:8}}><button className="btn" onClick=${()=>setReg({draft:reg.text,editing:true})}>Edit</button><button className="btn" onClick=${()=>saveReg('')}>Clear</button></div>`}
     <p className="mut" style=${{marginTop:10,marginBottom:2}}>Preview for ${sample0.name}:</p><div className="prev">${fill(reg.editing?reg.draft:reg.text,sample0)||'Nothing to preview yet.'}</div></div>
    <div className="card"><div className="ch"><span className="ci">🖼</span><div><h3>WhatsApp Photo</h3><p className="mut">Optional attachment for WhatsApp</p></div></div>
     <div className="row">${photo&&html`<img className="thumb" src=${photo} alt="Selected photo"/>`}
     <label className="btn" style=${{cursor:'pointer'}}>🖼 ${photo?'Replace Photo':'Choose Photo'}<input type="file" accept="image/*" onChange=${pick} hidden/></label>${photo&&html`<button className="btn" onClick=${()=>setPhoto('')}>Remove</button>`}</div></div>
    <${SearchBar} inputRef=${sr} value=${q} onChange=${setQ} ph="Search members across all wards..." onMic=${mic}/>
    ${q.trim()?(hits.length?html`<div className="search-results">${hits.length>100&&html`<p className="mut">Showing the first 100 of ${hits.length} matches. Type more to narrow down.</p>`}${hits.slice(0,100).map(m=>html`<button key=${m.id} className="res" onClick=${()=>{setQ('');open(m)}}><span className="av">👤</span><span style=${{flex:1}}><b>${m.name}</b><br/><span className="mut">${[relText(m),m.street,m.phone].filter(Boolean).join(' | ')}</span></span><${WardBadge} w=${m.ward}/><span className="chev">›</span></button>`)}</div>`:html`<div className="empty">No members found.</div>`)
     :html`<div className="grid">${WARDS.map(w=>html`<${WardTile} key=${w} w=${w} todo=${todo[w]} onClick=${()=>go('ward',w)}/>`)}<${WardTile} w="mixed" todo=${todo.mixed} onClick=${()=>go('ward','mixed')}/></div>
      ${Object.keys(todo).length>0&&html`<p className="mut" style=${{marginTop:8}}>⚠️ = members in that ward who are not registered yet.</p>`}`}</div>`;
  else if(scr==='ward'||scr==='all')body=html`<div className="pad"><${SearchBar} inputRef=${wsr} value=${wq} onChange=${setWq} ph=${scr==='ward'?'Search in '+LBL(ward)+'...':'Search all members...'}/><${StatusTabs} list=${found} value=${filt} onChange=${v=>{setFilt(v);setLim(150)}}/><p className="mut">${filt==='all'?'Total Members':(STATUS[filt]?STATUS[filt].label:'Unknown status')}: ${list.length}</p>
    ${list.length?html`<div className="member-grid">${list.slice(0,lim).map(m=>card(m,scr==='all'))}</div>`:html`<div className="empty">${scr==='ward'&&!members.some(m=>m.ward===ward)?LBL(ward)+' has no records yet. Tap + to add the first member.':'No members found.'}</div>`}${list.length>lim&&html`<button className="btn" style=${{width:'100%'}} onClick=${()=>setLim(lim+150)}>Show more (${list.length-lim} left)</button>`}</div>`;
  else if(scr==='detail'&&cur)body=html`<${Detail} m=${cur} ...${common} onStatus=${setStatus} contactStatus=${contactStatuses[cur.id]}/>`;
  else if(scr==='form')body=html`<${MemberForm} init=${edit||{ward:ward?ward:'',name:'',relType:'F',relName:'',house:'',street:'',phone:'',village:'Nalgonda'}} members=${members} onSave=${save} onCancel=${backToPrevious}/>`;
  else body=html`<${Settings} members=${members} addMany=${addMany} setStatusMany=${setStatusMany} onLogout=${logout} userEmail=${session&&session.user.email||''} activityIssue=${activityIssue}/>`;
  const title=scr==='home'?'MLC Ward-wise List':scr==='ward'?LBL(ward):scr==='all'?'All Members':scr==='detail'?'Member Details':scr==='form'?(edit?'Edit Member':'Add Member'):'Settings';
  const items=scr==='home'?[['Settings',()=>go('settings')],['All Members',()=>go('all')]]:scr==='ward'?[['Add member here',()=>navigate('form',{selected:null,editRecord:null})]]:scr==='detail'&&cur?[['Edit',()=>navigate('form',{selected:cur.id,editRecord:cur})],['Delete',()=>{if(confirm('Delete '+cur.name+'?')){remove(cur.id).then(ok=>{if(ok)backToPrevious()})}}]]:[];
  const menuEl=menu&&items.length>0&&html`<div className="menu">${items.map(([l,f])=>html`<button key=${l} onClick=${()=>{setMenu(false);f()}}>${l}</button>`)}</div>`;
  const back=scr==='home'?null:backToPrevious;
  return html`<div className=${'app'+(scr==='home'?' home-app':'')}><${Head} title=${title} onBack=${back} onMenu=${()=>go('settings')} menuEl=${menuEl} more=${items.length?()=>setMenu(!menu):null} right=${scr==='ward'?html`<button onClick=${()=>wsr.current&&wsr.current.focus()} aria-label="Search">🔍</button>`:null}/>${sync&&html`<div className="sync">${sync}</div>`}${body}
   ${toast&&html`<div className="toast" onClick=${()=>setToast(null)} role="status">${toast.to&&html`<b>Message for ${toast.to}:</b><br/>`}${toast.text}${toast.note&&html`<small>${toast.note}</small>`}</div>`}
   <nav><button className=${scr==='home'?'on':''} onClick=${()=>go('home')}><span className="ic">🏠</span>Home</button>
    <button onClick=${()=>{go('home');setTimeout(()=>sr.current&&sr.current.focus(),50)}}><span className="ic">🔍</span>Search</button>
    <button className="plus" aria-label="Add new member" onClick=${()=>navigate('form',{selected:null,editRecord:null})}>+</button>
    <button className=${scr==='all'?'on':''} onClick=${()=>go('all')}><span className="ic">👥</span>Members</button>
    <button className=${scr==='settings'?'on':''} onClick=${()=>go('settings')}><span className="ic">⚙️</span>Settings</button></nav></div>`;
}
ReactDOM.createRoot(document.getElementById('root')).render(html`<${App}/>`);
