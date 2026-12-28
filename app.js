"use strict";
const $=s=>document.querySelector(s), root=$("#root"), modal=$("#modal");
const cfg=window.AMMU_CONFIG||{};
function publicKey(key){if(typeof key!=="string")return false;if(key.startsWith("sb_publishable_"))return true;try{return JSON.parse(atob(key.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="anon";}catch{return false;}}
const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url||"") && !/remplace/i.test(cfg.url||"") && publicKey(cfg.key);
const db=configured&&window.supabase?window.supabase.createClient(cfg.url,cfg.key):null;
const state={user:null,member:null,page:"dashboard",period:null,metricPeriod:null,periods:[],ledger:[],requests:[],stock:[],members:[],invitations:[],audit:[],catalog:[],sales:[],lines:[],sessions:[],participants:[],metrics:[],meMetrics:[],settings:{tax_rate:0},authMode:"signin",loading:false};
const categories={ammo:"Munitions",weapon_melee:"Armes blanches",weapon_fire:"Armes à feu RP",equipment:"Objets",ppa:"PPA / Tests"};
const permissions={sales:"Enregistrer les ventes RP",registry:"Consulter le registre clients et séries",finance:"Finances et dépenses",stock:"Gestion des stocks",ppa:"Consulter les sessions PPA",ppa_manage:"Gérer les sessions et participants PPA",runs:"Déclarer des runs",reimbursements:"Déposer des notes de frais",review:"Modifier / valider / refuser les demandes",employees:"Voir les chiffres et grades de l’équipe",history:"Consulter l’historique d’audit"};
const pages=[["GESTION",[["dashboard","◈","Tableau de bord"],["sales","↗","Nouvelle vente"],["registry","▤","Registre clients"],["catalog","▦","Catalogue"],["ppa","◷","Sessions PPA"],["finances","≡","Finances et dépenses"],["stock","▦","Stocks"]]],["ENTREPRISE",[["employees","♟","Employés"],["personal","◉","Mon espace personnel"],["requests","▤","Déclarations de runs"],["reimbursements","↩","Notes de frais"]]],["COMPTABILITÉ",[["closing","◷","Clôture et taxes"],["history","◴","Historique"],["admin","⚙","Administration"]]]];
const own=()=>state.member?.role==="owner",can=p=>!!state.member&&(own()||state.member.permissions?.includes(p));
const allowed=p=>({dashboard:true,personal:true,sales:can("sales"),registry:can("sales")||can("registry"),catalog:can("sales")||can("registry")||can("stock"),ppa:can("ppa")||can("ppa_manage"),finances:can("finance"),stock:can("stock"),employees:can("employees"),requests:can("runs")||can("review"),reimbursements:can("reimbursements")||can("review"),closing:own(),history:can("history"),admin:own()})[p]===true;
const fmtRole=v=>v||"Employé";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=v=>new Intl.NumberFormat("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v)||0)+" $";
const cents=v=>Math.round((Number(v)||0)*100);
const date=v=>v?new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short"}).format(new Date(v)):"—";
const shortDate=v=>v?new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"2-digit"}).format(new Date(v)):"—";
const num=v=>Number(v)||0;
const brand=()=>'<div class="brand"><div class="brand-mark">A<span>N</span></div><div><strong>AMMU-NATION</strong><small>SANDY SHORES</small></div></div>';
const btn=(label,action,style="primary")=>'<button type="button" class="btn '+style+'" data-action="'+esc(action)+'">'+esc(label)+'</button>';
const empty=message=>'<div class="empty">'+esc(message)+'</div>';
const field=(label,name,opts={})=>'<label class="'+(opts.wide?"wide":"")+'">'+esc(label)+(opts.options?'<select name="'+name+'" '+(opts.required===false?"":"required")+'>'+opts.options.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(opts.value??"")?'selected':'')+'>'+esc(l)+'</option>').join("")+'</select>':opts.textarea?'<textarea name="'+name+'" maxlength="'+(opts.maxlength||1000)+'" '+(opts.required===false?"":"required")+'>'+esc(opts.value??"")+'</textarea>':'<input name="'+name+'" type="'+(opts.type||"text")+'" value="'+esc(opts.value??"")+'" '+(opts.required===false?"":"required")+' '+(opts.placeholder?'placeholder="'+esc(opts.placeholder)+'"':'')+' '+(opts.min!==undefined?'min="'+opts.min+'"':'')+' '+(opts.max!==undefined?'max="'+opts.max+'"':'')+' '+(opts.step?'step="'+opts.step+'"':'')+' '+(opts.maxlength?'maxlength="'+opts.maxlength+'"':'')+'>')+'</label>';
const amt=(label="Montant ($)",name="amount",value="",min=0.01)=>field(label,name,{type:"number",min,max:999999999999.99,step:"0.01",value});
const submit=label=>'<div class="actions"><button type="button" class="btn ghost" data-action="close-modal">Annuler</button><button type="submit" class="btn primary">'+esc(label)+'</button></div>';
const form=(type,body,label)=>'<form class="form-grid" data-form="'+type+'">'+body+submit(label)+'</form>';
const table=(heads,rows,emptyMessage="Aucune donnée pour le moment.")=>rows.length?'<div class="table-wrap"><table class="table"><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(cols=>'<tr>'+cols.map(c=>'<td>'+c+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>':empty(emptyMessage);
const tag=(text,style="")=>'<span class="tag '+style+'">'+esc(text)+'</span>';
const signed=e=>'<strong class="'+(e.direction==="income"?"positive":"negative")+'">'+(e.direction==="income"?"+ ":"− ")+esc(money(e.amount))+'</strong>';
const statusTag=s=>s==="approved"?tag("Validée","ok"):s==="rejected"?tag("Refusée","bad"):tag("En attente","wait");
function toast(message,error=false){const el=$("#toast");el.textContent=message;el.classList.toggle("error",error);el.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.hidden=true,6000);}
function showModal(title,body){$("#modal-content").innerHTML='<div class="dialog-top"><h2>'+esc(title)+'</h2>'+btn("✕","close-modal","ghost")+'</div>'+body;if(!modal.open)modal.showModal();}
function errorText(e){return String(e?.message||e||"Une erreur est survenue.");}
async function rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw error;return data;}
async function all(tableName,order="id"){let out=[];for(let start=0;;start+=500){const {data,error}=await db.from(tableName).select("*").order(order,{ascending:true}).range(start,start+499);if(error)throw error;out.push(...data);if(data.length<500)return out;}}
async function loadData(){
 const mine=await db.from("members").select("*").eq("id",state.user.id).maybeSingle();
 if(mine.error)throw mine.error;
 if(!mine.data||!mine.data.active){state.member=null;throw Error("Compte non autorisé ou suspendu.");}
 state.member=mine.data;
 if(!Array.isArray(state.member.permissions))throw Error("La migration V2 n’est pas encore installée dans Supabase.");
 const get=(permission,table,order)=>permission?all(table,order):Promise.resolve([]);
 const [periods,ledger,stock,members,requests,audit,settings,invitations,catalog,sales,lines,sessions,participants]=await Promise.all([
 can("finance")?all("periods"):rpc("rp_period_labels"),get(can("finance"),"ledger"),get(can("stock"),"stock"),get(own(),"members"),all("requests"),get(can("history"),"audit"),can("finance")?all("settings"):(can("sales")||can("registry")?rpc("rp_quota_rules").then(x=>[x]):Promise.resolve([])),get(own(),"invitations","email"),
 get(allowed("catalog"),"rp_catalog"),get(allowed("registry"),"rp_sales"),get(allowed("registry"),"rp_sale_lines"),get(allowed("ppa"),"rp_ppa_sessions"),get(can("ppa_manage"),"rp_ppa_participants")]);
 Object.assign(state,{periods,ledger,stock,members,requests,audit,settings:settings[0]||{tax_rate:0},invitations,catalog,sales,lines,sessions,participants});
 if(state.period===null||!periods.some(p=>p.id===state.period))state.period=active()?.id;
 if(state.metricPeriod===null)state.metricPeriod=active()?.id??"all";
 await loadMetrics();
 if(!allowed(state.page))state.page="dashboard";
}
async function loadMetrics(){
 const period=state.metricPeriod==="all"?null:Number(state.metricPeriod||active()?.id);
 const [mine,team]=await Promise.all([rpc("rp_employee_metrics",{p_period:period,p_self:true}),can("employees")?rpc("rp_employee_metrics",{p_period:period,p_self:false}):Promise.resolve([])]);
 state.meMetrics=mine;state.metrics=team;
}
function active(){return state.periods.find(p=>!p.closed_at);}
function selected(){return state.periods.find(p=>p.id===state.period)||active();}
function rowsFor(p=selected()){return state.ledger.filter(l=>l.period_id===p?.id);}
function totals(p=selected()){
 const rows=rowsFor(p),income=rows.filter(l=>l.direction==="income").reduce((n,l)=>n+cents(l.amount),0),expenses=rows.filter(l=>l.direction==="expense").reduce((n,l)=>n+cents(l.amount),0);
 const profit=income-expenses,balance=cents(p?.opening_balance)+profit,tax=p?.closed_at?cents(p.tax):Number((BigInt(Math.max(profit,0))*BigInt(cents(state.settings.tax_rate))+5000n)/10000n);
 return {income:income/100,expenses:expenses/100,profit:profit/100,balance:balance/100,tax:tax/100};
}
const periodControl=()=>'<label><select class="inline-select" id="period-select" aria-label="Période">'+[...state.periods].reverse().map(p=>'<option value="'+p.id+'" '+(p.id===selected()?.id?"selected":"")+'>Période #'+p.id+(p.closed_at?' · '+shortDate(p.opened_at)+' – '+shortDate(p.closed_at):' · En cours')+'</option>').join("")+'</select></label>';
const header=(title,desc,actions="")=>'<div class="page-header"><div><h1>'+esc(title)+'</h1><p class="muted">'+esc(desc)+'</p></div><div class="actions">'+actions+'</div></div>';
const panel=(title,body,action="")=>'<section class="panel"><div class="panel-heading"><h2>'+esc(title)+'</h2>'+action+'</div>'+body+'</section>';
const kpi=(title,val,icon,cls="",hero=false)=>'<div class="kpi '+(hero?"hero":"")+'"><div class="kpi-top">'+esc(title)+'<i aria-hidden="true">'+icon+'</i></div><strong class="'+cls+'">'+esc(val)+'</strong></div>';
const meta=(a,b)=>'<div class="meta-row"><span class="muted">'+esc(a)+'</span><strong>'+esc(b)+'</strong></div>';
function authView(message=""){
 const signup=state.authMode==="signup";
 root.innerHTML='<div class="auth-wrap"><section class="auth-hero">'+brand()+'<div><h1>Comptabilité<br>de l’entreprise.</h1><p>Gestion interne de l’Ammu-Nation Sandy Shores sur FiveM.</p></div><small>FIVEM · ESPACE PRIVÉ</small></section><section class="auth-main"><div><h2>'+(signup?"Créer mon espace personnel":"Connexion")+'</h2><p class="muted" style="margin-top:9px">'+(signup?"Utilise le code d’invitation transmis par le patron.":"Accède à ton espace de travail.")+'</p></div>'+(!db?'<div class="notice">Le site n’est pas relié à Supabase. Vérifie config.js.</div>':"")+(message?'<div class="notice">'+esc(message)+'</div>':"")+'<form data-form="auth"><label>Adresse e-mail<input type="email" name="email" required autocomplete="email"></label>'+(signup?'<label>Code d’invitation<input name="code" required maxlength="64" autocomplete="off" spellcheck="false"></label>':"")+'<label>Mot de passe<input type="password" name="password" minlength="'+(signup?12:8)+'" required autocomplete="'+(signup?"new-password":"current-password")+'"></label>'+(signup?'<label>Confirmer le mot de passe<input type="password" name="confirm" minlength="12" required autocomplete="new-password"></label>':"")+'<button class="btn primary" type="submit" '+(!db?"disabled":"")+'>'+(signup?"Créer mon espace":"Se connecter")+'</button></form><button class="btn ghost" data-action="auth-toggle">'+(signup?"J’ai déjà un compte":"Créer mon espace employé")+'</button></section></div>';
}
async function startSession(user){
 state.user=user;
 try{await rpc("claim_invitation");await loadData();render();}
 catch(e){state.user=null;state.member=null;await db.auth.signOut();authView(errorText(e));}
}
async function init(){
 if(!db){authView();return;}
 try{
 const {data,error}=await db.auth.getSession();if(error)throw error;
 if(data.session)await startSession(data.session.user);else authView();
 }catch(e){authView(errorText(e));}
 db.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT"){state.member=null;state.user=null;authView();}});
}
function render(){
 if(!state.member){authView();return;}
 const title=pages.flatMap(g=>g[1]).find(p=>p[0]===state.page)?.[2]||"Tableau de bord";
 root.innerHTML='<div class="shell"><div class="mobile-scrim" data-action="menu-close"></div><aside>'+brand()+pages.map(([name,items])=>{const visible=items.filter(x=>allowed(x[0]));return visible.length?'<div class="nav-group"><div class="nav-label">'+name+'</div>'+visible.map(([id,icon,label])=>'<button class="nav '+(state.page===id?"active":"")+'" data-page="'+id+'" '+(state.page===id?'aria-current="page"':'')+'><span aria-hidden="true">'+icon+'</span>'+label+'</button>').join("")+'</div>':"";}).join("")+'<div class="account"><div class="account-row"><div class="avatar">'+esc(state.member.display_name.slice(0,2).toUpperCase())+'</div><div><strong>'+esc(state.member.display_name)+'</strong><br><small>'+esc(state.member.grade)+'</small></div></div>'+btn("Changer mon mot de passe","password","ghost")+btn("Déconnexion","logout","ghost")+'</div></aside><div class="main"><div class="topbar"><button class="btn mobile-toggle" data-action="menu-open" aria-label="Ouvrir le menu">☰</button><div class="crumb">Ammu-Nation / '+esc(title)+'</div><div class="live">Connecté</div>'+btn("↻ Actualiser","refresh","ghost")+'</div><div class="content">'+({dashboard,sales,registry,catalog,ppa,personal,finances,stock,employees,requests:()=>requestPage("activity"),reimbursements:()=>requestPage("reimbursement"),closing,history,admin}[state.page]||dashboard)()+'</div></div></div>';
}
function chart(rows){
 const today=new Date(),days=Array.from({length:7},(_,i)=>{const d=new Date(today);d.setDate(today.getDate()-6+i);d.setHours(0,0,0,0);return {d,income:0,expense:0};});
 for(const r of rows){const d=new Date(r.created_at);d.setHours(0,0,0,0);const item=days.find(x=>+x.d===+d);if(item)item[r.direction]+=num(r.amount);}
 const max=Math.max(1,...days.flatMap(d=>[d.income,d.expense]));
 return '<div class="legend"><span><i class="dot"></i>Recettes</span><span><i class="dot red"></i>Dépenses</span></div><div class="chart">'+days.map(d=>'<div class="chart-day" title="'+esc(shortDate(d.d)+': '+money(d.income)+' de recettes, '+money(d.expense)+' de dépenses')+'"><div class="bar" style="height:'+Math.max(1,d.income/max*95)+'%"></div><div class="bar expense" style="height:'+Math.max(1,d.expense/max*95)+'%"></div></div>').join("")+'</div><div class="chart-labels">'+days.map(d=>'<span>'+shortDate(d.d)+'</span>').join("")+'</div>';
}
function ledgerTable(rows,limit){return table(["Date","Description","Catégorie","Montant","Auteur"],[...rows].reverse().slice(0,limit||rows.length).map(e=>[esc(date(e.created_at)),'<div class="wrap">'+esc(e.description)+'</div>',esc(e.category),signed(e),esc(e.actor_name)]),"Aucune écriture comptable pour cette période.");}
function finances(){
 const t=totals(),rows=rowsFor();
 return header("Finances et dépenses","Toutes les entrées et sorties d’argent.",periodControl()+btn("+ Nouvelle écriture","entry")+btn("Exporter CSV","export",""))+'<div class="kpis">'+kpi("Solde d’ouverture",money(selected()?.opening_balance),"◈","",true)+kpi("Recettes",money(t.income),"↗","positive")+kpi("Dépenses",money(t.expenses),"↘","negative")+kpi("Solde de période",money(t.balance),"=",t.balance<0?"negative":"positive")+'</div>'+panel("Journal comptable",'<div class="notice neutral">Les écritures sont conservées. Pour corriger une erreur, ajoute une contre-écriture et précise le motif.</div>'+ledgerTable(rows));
}
function stock(){
 return header("Stocks","Inventaire interne des articles RP.",btn("+ Nouvel article","add-stock"))+panel("Catalogue et quantités",'<div class="notice neutral">Une modification de stock n’est pas une dépense. Enregistre séparément les achats. Le catalogue de vente RP est indépendant du stock : les ventes V2 ne retirent pas les quantités ici.</div>'+table(["Article","Quantité","Prix unitaire","Action"],state.stock.map(s=>['<strong>'+esc(s.name)+'</strong>',tag(s.quantity,s.quantity===0?"bad":s.quantity<5?"wait":"ok"),esc(money(s.unit_price)),btn("Ajuster","stock:"+s.id,"small")]),"Aucun article. Ajoute tes produits RP."));
}
function closing(){
 const p=active(),t=totals(p),pending=state.requests.filter(r=>r.period_id===p?.id&&r.status==="pending").length;
 return header("Clôture et fiscalité","Bilan, taxes et report du solde.")+'<div class="two-cols equal-cols">'+panel("Période #"+p?.id+' en cours','<div>'+meta("Début de période",date(p?.opened_at))+meta("Solde d’ouverture",money(p?.opening_balance))+meta("Recettes",money(t.income))+meta("Dépenses",money(t.expenses))+meta("Bénéfice avant taxe",money(t.profit))+meta("Taux de taxe",state.settings.tax_rate+" %")+meta("Taxe estimée",money(t.tax))+'</div><div class="summary-total"><span>Solde après taxe / report</span><strong>'+money(t.balance-t.tax)+'</strong></div>'+(own()?(pending?'<div class="notice">Il reste '+pending+' demande(s) à traiter avant la clôture.</div>':btn("Clôturer la période","close-period")):""))+panel("Fonctionnement",'<div class="row-text muted">La taxe est calculée sur le bénéfice positif de la période. À la clôture, elle devient une dépense et le solde de fin est reporté dans la période suivante. Les demandes doivent être traitées avant de clôturer.</div>'+meta("Résultat estimé après taxe",money(t.profit-t.tax))+(own()?btn("Paramétrer la taxe","goto:admin",""):""))+'</div>'+panel("Semaines archivées",table(["Période","Ouverture","Clôture","Recettes","Dépenses","Taxe","Bénéfice net","Solde reporté"],[...state.periods].reverse().filter(p=>p.closed_at).map(p=>[esc("#"+p.id),esc(date(p.opened_at)),esc(date(p.closed_at)),esc(money(p.income)),esc(money(p.expenses)),esc(money(p.tax)),'<strong class="'+(num(p.income)-num(p.expenses)<0?"negative":"positive")+'">'+esc(money(num(p.income)-num(p.expenses)))+'</strong>',esc(money(p.closing_balance))]),"Aucune période clôturée."));
}
function history(){return header("Historique","Traçabilité des actions importantes.")+panel("Journal d’audit",table(["Date","Auteur","Action","Détails"],[...state.audit].reverse().map(a=>[esc(date(a.created_at)),esc(a.actor_name),esc(a.action),'<div class="wrap">'+esc(a.details)+'</div>']),"Aucune opération enregistrée."));}
function exportCSV(){
 const cell=v=>{let s=String(v??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const rows=rowsFor(),data=[["Date","Type","Catégorie","Description","Montant RP","Auteur"],...rows.map(r=>[date(r.created_at),r.direction==="income"?"Recette":"Dépense",r.category,r.description,String(r.amount).replace(".",","),r.actor_name])];
 const url=URL.createObjectURL(new Blob(["\ufeff"+data.map(r=>r.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="ammunation-finances-periode-"+selected()?.id+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function inputVal(form,name){return new FormData(form).get(name);}
const int=(form,name)=>Number(inputVal(form,name));
function go(page){if(allowed(page)){state.page=page;if(page==="finances")state.period=active()?.id;render();}}
async function mutate(name,args,message){
 if(state.loading)return;
 state.loading=true;let saved=false;
 try{await rpc(name,args);saved=true;if(modal.open)modal.close();await loadData();render();toast(message);}
 catch(e){if(!state.member){await db.auth.signOut();authView(errorText(e));}else toast(saved?"Opération enregistrée, mais l’actualisation a échoué. Clique sur Actualiser.":errorText(e),true);}
 finally{state.loading=false;}
}
const parisDay=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",weekday:"long",day:"2-digit",month:"long",year:"numeric"});
const parisClock=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const parisParts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
function parisLocal(v){const p=Object.fromEntries(parisParts.formatToParts(new Date(v)).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;}
function parisISO(s){const guess=Date.parse(s+":00Z");if(!Number.isFinite(guess))throw Error("Date invalide.");const possible=[1,2].map(h=>new Date(guess-h*3600000)).filter(d=>parisLocal(d)===s);if(!possible.length)throw Error("Cette heure n’existe pas lors du changement d’heure.");return possible.sort((a,b)=>a-b)[0].toISOString();}
const dayString=()=>parisLocal(new Date()).slice(0,10);
const metricControl=()=>'<label><select class="inline-select" id="metric-period" aria-label="Période des chiffres"><option value="all" '+(state.metricPeriod==="all"?"selected":"")+'>Toutes périodes</option>'+[...state.periods].reverse().map(p=>'<option value="'+p.id+'" '+(String(state.metricPeriod)===String(p.id)?"selected":"")+'>Période #'+p.id+(p.closed_at?" · "+shortDate(p.opened_at)+" – "+shortDate(p.closed_at):" · En cours")+'</option>').join("")+'</select></label>';
const who=s=>esc(s.customer_first+" "+s.customer_last);
const saleLines=id=>state.lines.filter(l=>l.sale_id===id);
const saleDetails=id=>saleLines(id).map(l=>'<div class="itemline"><span>'+esc(l.product_name)+' × '+l.quantity+(l.serial?'<small> · Série '+esc(l.serial)+'</small>':"")+'</span><strong>'+esc(money(l.line_total))+'</strong></div>').join("");
const searchInput=(placeholder)=>'<input class="search" data-filter-table placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder)+'">';
function dashboard(){
 if(!can("finance"))return personal();
 const p=active(),t=totals(p),rows=rowsFor(p),sales=rows.filter(r=>r.category==="Vente RP");
 return header("Tableau de bord","Comptabilité de l’entreprise · Période #"+(p?.id||"—")+" en cours",(can("sales")?btn("+ Nouvelle vente","goto:sales"):"")+btn("+ Écriture","entry",""))+
 '<div class="kpis">'+kpi("Solde entreprise",money(t.balance),"◈",t.balance<0?"negative":"",true)+kpi("Chiffre d’affaires et recettes",money(t.income),"↗","positive")+kpi("Dépenses",money(t.expenses),"↘","negative")+kpi("Bénéfice net comptabilisé",money(t.profit),"▥",t.profit<0?"negative":"positive")+'</div>'+
 '<div class="two-cols">'+panel("Activité des 7 derniers jours",chart(rows))+panel("Synthèse de la période",'<div>'+meta("Solde d’ouverture",money(p?.opening_balance))+meta("Ventes enregistrées",sales.length)+(can("review")?meta("Demandes en attente",state.requests.filter(r=>r.status==="pending").length):"")+meta("Taxe estimée",money(t.tax))+'</div><div class="summary-total"><span>Résultat après taxe estimée</span><strong class="'+(t.profit-t.tax<0?"negative":"positive")+'">'+money(t.profit-t.tax)+'</strong></div>',own()?btn("Voir les taxes","goto:closing","ghost"):"")+'</div>'+panel("Dernières opérations",ledgerTable(rows,8),btn("Toutes les finances","goto:finances","ghost"));
}
function personal(){
 const m=state.meMetrics[0]||{},mine=state.requests.filter(r=>r.member_id===state.member.id&&(state.metricPeriod==="all"||String(r.period_id)===String(state.metricPeriod)));
 return header("Mon espace personnel",state.member.display_name+" · "+state.member.grade,metricControl()+(can("runs")?btn("+ Déclarer un run","request:activity"):"")+(can("reimbursements")?btn("Note de frais","request:reimbursement",""):""))+
 '<div class="kpis">'+kpi("Mes ventes RP",money(m.sales_amount),"↗","positive",true)+kpi("Nombre de ventes",m.sales_count||0,"≡")+kpi("Runs validés",m.runs_approved||0,"✓","positive")+kpi("Rémunérations comptabilisées",money(m.run_pay),"◈","positive")+'</div>'+
 '<div class="two-cols equal-cols">'+panel("Mes résultats",meta("Articles RP vendus",m.items_sold||0)+meta("Runs déclarés",m.run_count||0)+meta("Quantité de runs validée",m.run_quantity||0)+meta("Notes de frais validées",money(m.reimbursements)))+panel("Mon compte",meta("Nom RP",state.member.display_name)+meta("Grade",state.member.grade)+meta("Accès actif","Oui")+btn("Changer mon mot de passe","password",""))+'</div>'+
 panel("Mes déclarations et remboursements",requestTable([...mine].reverse(),false));
}
function catalog(){
 const rows=[...state.catalog].sort((a,b)=>a.position-b.position||a.id-b.id);
 return header("Catalogue des articles RP","Articles et tarifs de l’affiche Ammu-Nation.",own()?btn("+ Ajouter un article","catalog-new"):"")+
 '<div class="catalog-grid">'+Object.entries(categories).map(([key,title])=>panel(title,table(["Article RP","Prix",""],rows.filter(r=>r.category===key).map(r=>[esc(r.name)+(r.active?"":" "+tag("Désactivé","bad")),esc(money(r.unit_price)),own()?btn("Modifier","catalog:"+r.id,"small"):""]),"Aucun article."))).join("")+'</div>';
}
function productSelect(){
 return '<select class="product-input" required><option value="">Choisir un article RP</option>'+Object.entries(categories).map(([k,l])=>'<optgroup label="'+esc(l)+'">'+state.catalog.filter(p=>p.active&&p.category===k).map(p=>'<option value="'+p.id+'">'+esc(p.name)+' — '+esc(money(p.unit_price))+'</option>').join("")+'</optgroup>').join("")+'</select>';
}
function cartLine(){return '<div class="cart-line" data-sale-line><label>Article RP'+productSelect()+'</label><label>Quantité<input class="qty-input" type="number" min="1" max="100000" step="1" value="1" required></label><label data-serial-label>Numéro de série RP<input class="serial-input" maxlength="100" placeholder="Si applicable" disabled></label><div class="cart-price"><small>Montant</small><strong data-line-total>0,00 $</strong></div><button class="btn ghost remove-line" type="button" aria-label="Retirer la ligne" data-action="remove-line">✕</button></div>';}
function sales(){
 const s=state.settings;
 return header("Nouvelle vente RP","Enregistrement interne · Dollars fictifs · Paiement en jeu par carte bancaire.",btn("Voir le registre","goto:registry",""))+
 '<form class="sale-form" data-form="sale-v2"><div class="two-cols sale-top">'+panel("Client RP",'<div class="form-grid">'+field("Prénom RP","first",{maxlength:80})+field("Nom RP","last",{maxlength:80})+'<label class="wide check"><input type="checkbox" name="identity"> Pièce d’identité virtuelle vérifiée</label><div class="wide">'+btn("Vérifier le quota du client","check-quota","")+'</div><div id="quota-result" class="wide notice neutral">Renseigne l’identité du personnage avant de vérifier. Ne saisis aucune pièce réelle.</div></div>')+
 panel("Règles de vente",'<div>'+meta("Quota armes",s.weapon_limit_scope==="firearm"?"1 arme à feu RP":"1 arme RP")+meta("Quota munitions",s.ammo_limit_scope==="product"?"100 par article":"100 au total")+meta("Période de quota",s.quota_window==="rolling"?"7 jours glissants":"Lundi – dimanche (Paris)")+'</div><small>Les quotas sont vérifiés dans la base de données avant chaque enregistrement, y compris si plusieurs vendeurs utilisent le site.</small>')+'</div>'+
 panel("Panier de vente",'<div id="cart-lines">'+cartLine()+'</div><div class="actions">'+btn("+ Ajouter un article","add-line","")+'</div>'+field("Note interne (facultatif)","note",{wide:true,required:false,maxlength:500})+'<div class="summary-total"><span>Total à encaisser en jeu</span><strong id="cart-total">0,00 $</strong></div><div class="actions"><button type="submit" class="btn primary">Enregistrer la vente RP</button></div>')+'</form>';
}
function updateCart(){
 let total=0;
 document.querySelectorAll("[data-sale-line]").forEach(row=>{
  const product=state.catalog.find(p=>String(p.id)===row.querySelector(".product-input").value),qty=row.querySelector(".qty-input"),serial=row.querySelector(".serial-input");
  const isFire=product?.category==="weapon_fire",isMelee=product?.category==="weapon_melee";
  if(isFire){qty.max=1;qty.value=1;}else qty.max=100000;
  serial.disabled=!isFire&&!isMelee;serial.required=!!isFire;
  if(serial.disabled)serial.value="";
  const sum=product?num(product.unit_price)*num(qty.value):0;total+=sum;
  row.querySelector("[data-line-total]").textContent=money(sum);
 });
 if($("#cart-total"))$("#cart-total").textContent=money(total);
}
function quotaMarkup(q){
 const ammo=q.ammo_scope==="product"?Object.entries(q.ammo_by_product||{}).map(([id,qty])=>meta(state.catalog.find(p=>String(p.id)===id)?.name||"Article #"+id,qty+" / 100")).join("")||'<p class="muted">Aucune munition enregistrée.</p>':meta("Munitions",q.ammo_used+" / 100");
 return '<div class="quota-view">'+meta("Armes utilisées",q.weapon_used+" / 1")+ammo+'<small>Début du contrôle : '+esc(date(q.window_start))+' · '+(q.window==="rolling"?"7 jours glissants":"semaine de Paris")+'</small></div>';
}
async function checkQuota(form){
 const target=form?.querySelector("#quota-result")||$("#registry-quota");
 if(!target||!form)return;
 const first=form.elements.first?.value.trim(),last=form.elements.last?.value.trim();
 if(!first||!last){target.textContent="Saisis le prénom et le nom RP.";return;}
 target.textContent="Vérification en cours…";
 try{const q=await rpc("rp_quota",{p_first:first,p_last:last});target.innerHTML=quotaMarkup(q);}catch(e){target.textContent=errorText(e);}
}
function registry(){
 const sales=[...state.sales].reverse();
 return header("Registre clients et numéros de série",can("registry")?"Toutes les ventes RP enregistrées depuis la V2.":"Tes ventes RP et le contrôle des quotas.",can("sales")?btn("+ Nouvelle vente","goto:sales"):"")+
 panel("Vérifier le quota d’un personnage",'<form data-form="quota-lookup" class="form-grid">'+field("Prénom RP","first",{maxlength:80})+field("Nom RP","last",{maxlength:80})+'<div id="registry-quota" class="wide notice neutral">Aucun document réel à enregistrer.</div><div class="actions"><button type="submit" class="btn primary">Vérifier</button></div></form>')+
 panel("Journal des ventes RP",'<div class="actions">'+searchInput("Rechercher un nom, article, numéro…")+'</div>'+table(["Date","Client RP","Identité","Articles / séries","Vendeur","Total"],sales.map(s=>[esc(date(s.created_at)),'<strong>'+who(s)+'</strong>',tag(s.identity_checked?"Vérifiée":"Non requise",s.identity_checked?"ok":""),'<div class="wrap">'+saleDetails(s.id)+'</div>',esc(s.seller_name),'<strong class="positive">'+esc(money(s.total))+'</strong>']),"Aucune vente RP V2 enregistrée."));
}
const ppaStatus={scheduled:"Planifiée",completed:"Terminée",cancelled:"Annulée"};
const personStatus={registered:"Inscrit",present:"Présent",passed:"Réussi",failed:"Échoué",cancelled:"Annulé"};
function ppa(){
 const sessions=[...state.sessions].sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
 const upcoming=sessions.filter(s=>s.status==="scheduled"&&new Date(s.ends_at)>=new Date());
 const make=s=>{const parts=state.participants.filter(p=>p.session_id===s.id),count=parts.filter(p=>p.status!=="cancelled").length;
 return '<div class="session-card"><div class="session-date"><strong>'+esc(parisDay.format(new Date(s.starts_at)))+'</strong><span>'+esc(parisClock.format(new Date(s.starts_at)))+' – '+esc(parisClock.format(new Date(s.ends_at)))+' (Paris)</span></div><div>'+tag(ppaStatus[s.status],s.status==="scheduled"?"wait":s.status==="completed"?"ok":"bad")+' <span class="muted">'+(can("ppa_manage")?count+" / ":"Capacité : ")+s.capacity+' places</span></div><small>Moniteur : '+esc(s.trainer_name)+'</small>'+(s.note?'<p class="row-text">'+esc(s.note)+'</p>':"")+(can("ppa_manage")?'<div class="actions">'+btn("Modifier","session:"+s.id,"small")+btn("Participants","participants:"+s.id,"small")+'</div>':"")+'</div>';};
 return header("Sessions PPA RP","Jour, date et horaires de tes sessions (heure de Paris).",can("ppa_manage")?btn("+ Programmer une session","session-new"):"")+
 panel("Sessions à venir",upcoming.length?'<div class="session-list">'+upcoming.map(make).join("")+'</div>':empty("Aucune session programmée."))+
 panel("Sessions passées ou annulées",sessions.filter(s=>!upcoming.includes(s)).length?'<div class="session-list">'+sessions.filter(s=>!upcoming.includes(s)).reverse().map(make).join("")+'</div>':empty("Aucun historique de session."));
}
function employees(){
 return header("Employés","Grades et résultats par période comptable.",metricControl()+(own()?btn("+ Recruter un employé","invite"):""))+panel("Listing de l’équipe",'<div class="actions">'+searchInput("Rechercher un employé…")+'</div>'+table(["Employé","Grade","État","Ventes ($)","Ventes","Articles","Runs déclarés / validés","Quantité validée","Rémunérations","Action"],state.metrics.map(m=>['<strong>'+esc(m.display_name)+'</strong>',esc(m.grade),tag(m.active?"Actif":"Suspendu",m.active?"ok":"bad"),'<strong class="positive">'+esc(money(m.sales_amount))+'</strong>',esc(m.sales_count),esc(m.items_sold),esc(m.run_count+" / "+m.runs_approved),esc(m.run_quantity),esc(money(m.run_pay)),own()&&state.members.some(x=>x.id===m.member_id&&x.role!=="owner")?btn("Grade / droits","member:"+m.member_id,"small"):"—"]),"Aucun membre."));
}
function requestTable(rows,review=true){
 return table(["Date","Employé","Objet / détails","Quantité / date du run","Demandé","Comptabilisé","Statut","Action"],rows.map(r=>[esc(date(r.created_at)),esc(r.member_name),'<div class="wrap"><strong>'+esc(r.title)+'</strong><br><small>'+esc(r.details)+'</small>'+(r.review_note?'<br><small>Note : '+esc(r.review_note)+'</small>':"")+'</div>',r.kind==="activity"?(r.run_quantity??"—")+" · "+esc(r.run_date||"—"):"—",esc(money(r.amount)),r.approved_amount===null?"—":esc(money(r.approved_amount)),statusTag(r.status),review&&can("review")&&r.status==="pending"&&(own()||r.member_id!==state.member.id)?btn("Traiter","review:"+r.id,"small"):"—"]),"Aucune demande.");
}
function requestPage(kind){
 const isWork=kind==="activity",rows=state.requests.filter(r=>r.kind===kind);
 return header(isWork?"Déclarations de runs":"Notes de frais",isWork?"Déclaration, quantité, date et rémunération à valider.":"Dépose les dépenses personnelles à rembourser.",(isWork?can("runs"):can("reimbursements"))?btn(isWork?"+ Déclarer un run":"+ Note de frais","request:"+kind):"")+
 '<div class="kpis">'+kpi("En attente",rows.filter(r=>r.status==="pending").length,"◷","",true)+kpi("Validées",rows.filter(r=>r.status==="approved").length,"✓","positive")+kpi("Refusées",rows.filter(r=>r.status==="rejected").length,"×","negative")+kpi("Total comptabilisé",money(rows.filter(r=>r.status==="approved").reduce((n,r)=>n+num(r.approved_amount),0)),"◈")+'</div>'+
 panel("Demandes en attente",requestTable([...rows].reverse().filter(r=>r.status==="pending")))+panel("Demandes traitées",requestTable([...rows].reverse().filter(r=>r.status!=="pending")));
}
const checks=(perms=[])=>'<fieldset class="permissions wide"><legend>Accès autorisés</legend><div class="muted">L’espace personnel reste accessible à tous les membres actifs.</div>'+Object.entries(permissions).map(([k,label])=>'<label class="check"><input type="checkbox" name="permission" value="'+k+'" '+(perms.includes(k)?"checked":"")+'> '+esc(label)+'</label>').join("")+'</fieldset>';
function admin(){
 const initialAllowed=!state.ledger.length&&!state.periods.some(p=>p.closed_at),s=state.settings;
 return header("Administration","Règles RP, paramètres et accès des employés.",btn("+ Recruter un employé","invite"))+
 '<div class="two-cols equal-cols">'+panel("Paramètres comptables",'<form class="form-grid" data-form="settings">'+field("Taux de taxe (%)","tax",{type:"number",min:0,max:100,step:"0.01",value:s.tax_rate})+(initialAllowed?field("Solde initial ($)","initial",{type:"number",min:-999999999999.99,max:999999999999.99,step:"0.01",value:active()?.opening_balance}):'<div class="notice neutral">Solde initial verrouillé après la première écriture.</div>')+'<div class="actions"><button class="btn primary" type="submit">Enregistrer</button></div></form>')+
 panel("Quotas des ventes RP",'<form class="form-grid" data-form="quota-settings">'+field("1 arme par période","weapon",{wide:true,options:[["all","Toutes les armes RP"],["firearm","Armes à feu RP et harpon seulement"]],value:s.weapon_limit_scope})+field("100 munitions","ammo",{wide:true,options:[["total","Tous types confondus"],["product","Par article"]],value:s.ammo_limit_scope})+field("Période","window",{wide:true,options:[["calendar","Lundi 00h00 – dimanche (Paris)"],["rolling","7 jours glissants"]],value:s.quota_window})+'<div class="actions"><button class="btn primary" type="submit">Enregistrer les quotas</button></div></form>')+'</div>'+
 panel("Autorisations en attente",'<p class="muted">Un code d’invitation est généré une seule fois. L’employé choisit son mot de passe. L’autorisation expire au bout de 7 jours.</p>'+table(["Adresse e-mail","Nom RP","Grade","Mode / expiration","Action"],state.invitations.map(i=>[esc(i.email),esc(i.display_name),esc(i.grade),i.token_hash?esc(date(i.expires_at)):"Compte manuel",btn("Annuler","cancel-invite:"+i.email,"small")]),"Aucune invitation."),btn("Gérer les droits","goto:employees",""));
}
function formSession(s){
 const defaultStart=parisLocal(new Date(Date.now()+3600000)),defaultEnd=parisLocal(new Date(Date.now()+7200000));
 return form("session",'<input type="hidden" name="id" value="'+(s?.id||"")+'">'+field("Début (heure de Paris)","start",{type:"datetime-local",value:s?parisLocal(s.starts_at):defaultStart})+field("Fin (heure de Paris)","end",{type:"datetime-local",value:s?parisLocal(s.ends_at):defaultEnd})+field("Nombre de places","capacity",{type:"number",min:1,max:100,step:1,value:s?.capacity||10})+field("Statut","status",{options:Object.entries(ppaStatus),value:s?.status||"scheduled"})+field("Informations internes","note",{wide:true,textarea:true,required:false,value:s?.note||""}),"Enregistrer la session");
}
function formParticipant(s,p){
 return form("participant",'<input type="hidden" name="id" value="'+(p?.id||"")+'"><input type="hidden" name="session" value="'+s.id+'">'+field("Prénom RP","first",{maxlength:80,value:p?.customer_first||""})+field("Nom RP","last",{maxlength:80,value:p?.customer_last||""})+field("Statut / résultat RP","status",{wide:true,options:Object.entries(personStatus),value:p?.status||"registered"})+field("Note interne","note",{wide:true,textarea:true,required:false,value:p?.note||""}),"Enregistrer");
}
function action(a,target){
 if(a==="auth-toggle"){state.authMode=state.authMode==="signin"?"signup":"signin";authView();return;}
 if(a==="close-modal"){modal.close();return;}
 if(!state.member)return;
 if(a==="menu-open"||a==="menu-close"){$(".shell")?.classList.toggle("menu-open",a==="menu-open");return;}
 if(a==="logout"){db.auth.signOut().then(({error})=>{if(error)toast(errorText(error),true);else{state.user=null;state.member=null;state.page="dashboard";state.period=null;state.metricPeriod=null;state.authMode="signin";authView();}});return;}
 if(a==="refresh"){if(state.loading)return;state.loading=true;loadData().then(()=>{render();toast("Données actualisées.");}).catch(async e=>{if(!state.member){await db.auth.signOut();authView(errorText(e));}else toast(errorText(e),true);}).finally(()=>state.loading=false);return;}
 if(a.startsWith("goto:")){go(a.slice(5));return;}
 if(a==="export"&&can("finance")){exportCSV();return;}
 if(a==="password"){showModal("Changer mon mot de passe",'<form class="form-grid" data-form="password"><label class="wide">Nouveau mot de passe (12 caractères minimum)<input type="password" name="password" required minlength="12" autocomplete="new-password"></label><label class="wide">Confirmation<input type="password" name="confirm" required minlength="12" autocomplete="new-password"></label>'+submit("Changer le mot de passe")+'</form>');return;}
 if(a==="entry"&&can("finance")){
  showModal("Nouvelle écriture",form("entry",field("Type","direction",{options:[["income","Recette"],["expense","Dépense"]]})+field("Catégorie","category",{options:[["Autre recette","Autre recette"],["Achat de stock","Achat de stock"],["Salaire","Salaire"],["Prime","Prime"],["Fournitures","Fournitures"],["Frais d’entreprise","Frais d’entreprise"],["Correction","Correction"],["Autre dépense","Autre dépense"]]})+field("Description / justificatif","description",{wide:true,maxlength:250})+amt(),"Comptabiliser"));return;
 }
 if(a==="add-stock"&&can("stock")){
  showModal("Nouvel article RP",form("add-stock",field("Nom de l’article","name",{wide:true,maxlength:100})+field("Quantité disponible","quantity",{type:"number",min:0,max:10000000,step:1,value:0})+amt("Prix unitaire ($)","price","0",0),"Créer l’article"));return;
 }
 if(a.startsWith("stock:")&&can("stock")){
  const s=state.stock.find(x=>x.id===Number(a.slice(6)));if(!s)return;
  showModal("Ajuster le stock",'<p class="muted">'+esc(s.name)+' · quantité actuelle : '+s.quantity+'</p>'+form("adjust-stock",'<input type="hidden" name="id" value="'+s.id+'">'+field("Variation (+ entrée / − sortie)","delta",{type:"number",min:-s.quantity,max:10000000-s.quantity,step:1,value:0})+amt("Prix unitaire ($)","price",s.unit_price,0)+field("Motif","reason",{wide:true,maxlength:250}),"Enregistrer"));return;
 }
 if(a==="add-line"&&can("sales")){if(document.querySelectorAll("[data-sale-line]").length>=30){toast("Maximum 30 lignes par vente.");return;}$("#cart-lines")?.insertAdjacentHTML("beforeend",cartLine());updateCart();return;}
 if(a==="remove-line"&&can("sales")){const rows=document.querySelectorAll("[data-sale-line]");if(rows.length>1)target?.closest("[data-sale-line]")?.remove();else toast("Le panier doit contenir au moins une ligne.");updateCart();return;}
 if(a==="check-quota"&&can("sales")){checkQuota(target.closest("form"));return;}
 if((a==="catalog-new"||a.startsWith("catalog:"))&&own()){
  const p=a==="catalog-new"?null:state.catalog.find(x=>x.id===Number(a.slice(8)));
  showModal(p?"Modifier l’article RP":"Ajouter un article RP",form("catalog",'<input type="hidden" name="id" value="'+(p?.id||"")+'">'+field("Nom","name",{wide:true,maxlength:120,value:p?.name||""})+field("Catégorie","category",{options:Object.entries(categories),value:p?.category||"equipment"})+amt("Tarif fictif ($)","price",p?.unit_price||"")+field("Disponibilité","active",{options:[["true","Actif"],["false","Désactivé"]],value:String(p?.active??true),wide:true}),"Enregistrer"));return;
 }
 if((a==="session-new"||a.startsWith("session:"))&&can("ppa_manage")){
  const s=a==="session-new"?null:state.sessions.find(x=>x.id===Number(a.slice(8)));
  showModal(s?"Modifier la session PPA RP":"Programmer une session PPA RP",formSession(s));return;
 }
 if(a.startsWith("participants:")&&can("ppa_manage")){
  const s=state.sessions.find(x=>x.id===Number(a.slice(13)));if(!s)return;
  const ps=state.participants.filter(p=>p.session_id===s.id);
  showModal("Participants · Session #"+s.id,(s.status==="scheduled"?btn("+ Inscrire un participant","participant-new:"+s.id):"")+table(["Personnage RP","Résultat","Action"],ps.map(p=>[who(p),tag(personStatus[p.status],p.status==="passed"?"ok":p.status==="failed"?"bad":"wait"),s.status==="cancelled"?"—":btn("Modifier","participant:"+p.id,"small")]),"Aucun participant."));return;
 }
 if(a.startsWith("participant-new:")&&can("ppa_manage")){const s=state.sessions.find(x=>x.id===Number(a.slice(16)));if(s)showModal("Inscrire un participant RP",formParticipant(s,null));return;}
 if(a.startsWith("participant:")&&can("ppa_manage")){const p=state.participants.find(x=>x.id===Number(a.slice(12))),s=state.sessions.find(x=>x.id===p?.session_id);if(s&&p)showModal("Modifier le participant RP",formParticipant(s,p));return;}
 if(a.startsWith("request:")){
  const kind=a.slice(8),work=kind==="activity";if(!["activity","reimbursement"].includes(kind)||(work&&!can("runs"))||(!work&&!can("reimbursements")))return;
  showModal(work?"Déclarer un run":"Nouvelle note de frais",form("request",'<input type="hidden" name="kind" value="'+kind+'">'+field(work?"Type de run / activité":"Objet","title",{wide:true,maxlength:140})+(work?field("Quantité réalisée","quantity",{type:"number",min:1,max:10000000,step:1,value:1})+field("Date du run","date",{type:"date",value:dayString(),max:dayString()}):"")+field("Détails / justificatif RP","details",{textarea:true,required:false,wide:true})+amt(work?"Rémunération demandée ($)":"Montant à rembourser ($)","amount","0",0),"Envoyer la demande"));return;
 }
 if(a.startsWith("review:")&&can("review")){
  const r=state.requests.find(x=>x.id===Number(a.slice(7)));if(!r)return;
  showModal("Traiter la demande",'<div class="notice neutral"><strong>'+esc(r.member_name)+'</strong><p>Montant demandé : '+money(r.amount)+'</p></div><form class="form-grid" data-form="review"><input type="hidden" name="id" value="'+r.id+'">'+field("Objet / type de run","title",{wide:true,maxlength:140,value:r.title})+(r.kind==="activity"?field("Quantité","quantity",{type:"number",required:r.run_quantity!==null,min:1,max:10000000,step:1,value:r.run_quantity??""})+field("Date","date",{type:"date",required:r.run_date!==null,value:r.run_date||"",max:dayString()}):"")+field("Détails","details",{wide:true,textarea:true,required:false,value:r.details})+amt("Montant à valider ($)","amount",r.amount,0)+field("Note du responsable","review-note",{wide:true,textarea:true,required:false,value:r.review_note||""})+'<div class="wide notice neutral">Modifier conserve la demande en attente. Valider comptabilise une dépense unique. Refuser ne débite rien.</div><div class="actions"><button type="submit" class="btn danger" name="mode" value="reject" formnovalidate>Refuser</button><button type="submit" class="btn" name="mode" value="edit">Modifier</button><button type="submit" class="btn primary" name="mode" value="approve">Valider et comptabiliser</button></div></form>');return;
 }
 if(a==="invite"&&own()){
  showModal("Recruter un employé",form("invite",field("Nom RP","name",{maxlength:80,wide:true})+field("Adresse e-mail autorisée","email",{type:"email",maxlength:254,wide:true})+field("Grade (personnalisable)","grade",{maxlength:80,value:"Employé",wide:true})+field("Mode d’accès","mode",{options:[["code","Code d’invitation — création autonome"],["manual","Compte Auth créé manuellement"]],wide:true})+checks(["runs","reimbursements"]),"Créer l’autorisation"));return;
 }
 if(a.startsWith("cancel-invite:")&&own()){const email=a.slice(14);if(confirm("Annuler l’autorisation pour "+email+" ?"))mutate("cancel_invitation",{p_email:email},"Autorisation annulée.");return;}
 if(a.startsWith("member:")&&own()){
  const m=state.members.find(x=>x.id===a.slice(7));if(!m||m.role==="owner")return;
  showModal("Grade et permissions",form("member",'<input type="hidden" name="id" value="'+esc(m.id)+'">'+field("Nom RP","name",{value:m.display_name,wide:true,maxlength:80})+field("Grade","grade",{value:m.grade,maxlength:80})+field("Accès","active",{options:[["true","Actif"],["false","Suspendu"]],value:String(m.active)})+checks(m.permissions),"Enregistrer les droits"));return;
 }
 if(a==="copy-code"){const code=$("#invite-code")?.value;if(code)navigator.clipboard.writeText(code).then(()=>toast("Code copié.")).catch(()=>toast("Sélectionne le code et copie-le manuellement.",true));return;}
 if(a==="close-period"&&own()){
  const p=active(),t=totals(p);if(!p)return;
  showModal("Confirmer la clôture",'<div class="notice">Cette action archive définitivement la période #'+p.id+' et ouvre la suivante. Les quotas RP sont indépendants.</div><div>'+meta("Recettes",money(t.income))+meta("Dépenses hors taxe",money(t.expenses))+meta("Taxe à débiter",money(t.tax))+meta("Solde à reporter",money(t.balance-t.tax))+'</div>'+form("close-period",'<input type="hidden" name="id" value="'+p.id+'"><input type="hidden" name="tax" value="'+t.tax+'"><input type="hidden" name="income" value="'+t.income+'"><input type="hidden" name="expenses" value="'+t.expenses+'">',"Clôturer définitivement"));return;
 }
}
document.addEventListener("click",e=>{const target=e.target.closest("[data-action],[data-page]");if(!target)return;if(target.dataset.page){go(target.dataset.page);return;}action(target.dataset.action,target);});
document.addEventListener("input",e=>{
 if(e.target.matches("[data-filter-table]")){
  const query=e.target.value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"").trim();
  e.target.closest(".panel").querySelectorAll("tbody tr").forEach(row=>{row.hidden=!row.textContent.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"").includes(query);});
 }
 if(e.target.closest("[data-sale-line]"))updateCart();
 if(e.target.closest('form[data-form="sale-v2"],form[data-form="quota-lookup"]')&&["first","last"].includes(e.target.name)){const target=e.target.closest("form").querySelector("#quota-result,#registry-quota");if(target)target.textContent="Identité modifiée : vérifie de nouveau le quota.";}
});
document.addEventListener("change",async e=>{
 if(e.target.id==="period-select"){state.period=Number(e.target.value);render();return;}
 if(e.target.id==="metric-period"){
  if(state.loading)return;state.loading=true;state.metricPeriod=e.target.value==="all"?"all":Number(e.target.value);
  try{await loadMetrics();render();}catch(err){toast(errorText(err),true);}finally{state.loading=false;}return;
 }
 if(e.target.closest("[data-sale-line]"))updateCart();
});
document.addEventListener("submit",async e=>{
 const f=e.target;if(!f.matches("form[data-form]"))return;e.preventDefault();
 if(state.loading)return;
 const type=f.dataset.form,v=n=>inputVal(f,n),n=k=>int(f,k),button=e.submitter||f.querySelector('button[type="submit"]'),
 perms=()=>new FormData(f).getAll("permission");
 if(button)button.disabled=true;
 try{
  if(type==="auth"){
   state.loading=true;
   try{
    if(state.authMode==="signup"){
     if(v("password")!==v("confirm"))throw Error("Les mots de passe ne correspondent pas.");
     const response=await fetch(cfg.url.replace(/\/$/,"")+"/functions/v1/register-employee",{method:"POST",headers:{"Content-Type":"application/json","apikey":cfg.key},body:JSON.stringify({email:v("email"),code:String(v("code")).trim(),password:v("password")})});
     if(!response.ok){let msg="Création impossible. Vérifie ton code ou contacte le patron.";try{const obj=await response.json();if(typeof obj.error==="string")msg=obj.error;}catch{}throw Error(msg);}
     state.authMode="signin";
    }
    const {data,error}=await db.auth.signInWithPassword({email:v("email"),password:v("password")});if(error)throw error;await startSession(data.user);
   }catch(err){toast(errorText(err),true);}finally{state.loading=false;}return;
  }
  if(!state.member)return;
  if(type==="quota-lookup"){await checkQuota(f);return;}
  if(type==="password"){
   if(v("password")!==v("confirm"))throw Error("Les mots de passe ne correspondent pas.");
   state.loading=true;try{const {error}=await db.auth.updateUser({password:v("password")});if(error)throw error;modal.close();toast("Mot de passe modifié.");}finally{state.loading=false;}return;
  }
  if(type==="entry"&&can("finance"))await mutate("add_entry",{p_direction:v("direction"),p_category:v("category"),p_description:v("description"),p_amount:n("amount")},"Écriture enregistrée.");
  else if(type==="sale-v2"&&can("sales")){
   const lines=[...f.querySelectorAll("[data-sale-line]")].map(row=>({product_id:Number(row.querySelector(".product-input").value),quantity:Number(row.querySelector(".qty-input").value),serial:row.querySelector(".serial-input").value.trim()||null}));
   await mutate("rp_record_sale",{p_first:v("first"),p_last:v("last"),p_identity:v("identity")==="on",p_lines:lines,p_note:v("note")},"Vente RP enregistrée et comptabilisée.");
  }
  else if(type==="catalog"&&own())await mutate("rp_set_catalog",{p_id:v("id")?n("id"):null,p_name:v("name"),p_category:v("category"),p_price:n("price"),p_active:v("active")==="true"},"Catalogue mis à jour.");
  else if(type==="add-stock"&&can("stock"))await mutate("create_stock",{p_name:v("name"),p_qty:n("quantity"),p_price:n("price")},"Article créé.");
  else if(type==="adjust-stock"&&can("stock"))await mutate("adjust_stock",{p_id:n("id"),p_delta:n("delta"),p_price:n("price"),p_reason:v("reason")},"Stock ajusté.");
  else if(type==="session"&&can("ppa_manage"))await mutate("rp_save_session",{p_id:v("id")?n("id"):null,p_start:parisISO(v("start")),p_end:parisISO(v("end")),p_capacity:n("capacity"),p_note:v("note"),p_status:v("status")},"Session PPA sauvegardée.");
  else if(type==="participant"&&can("ppa_manage"))await mutate("rp_save_participant",{p_id:v("id")?n("id"):null,p_session:n("session"),p_first:v("first"),p_last:v("last"),p_status:v("status"),p_note:v("note")},"Participant sauvegardé.");
  else if(type==="request")await mutate("rp_submit_request",{p_kind:v("kind"),p_title:v("title"),p_details:v("details"),p_qty:v("quantity")?n("quantity"):null,p_date:v("date")||null,p_amount:n("amount")},"Demande envoyée.");
  else if(type==="review"&&can("review")){
   const mode=button?.value||"approve";
   if(mode==="reject"&&!confirm("Refuser cette demande sans impact comptable ?"))return;
   await mutate("rp_review_request",{p_id:n("id"),p_mode:mode,p_title:v("title"),p_details:v("details"),p_qty:v("quantity")?n("quantity"):null,p_date:v("date")||null,p_amount:n("amount"),p_note:v("review-note")},"Demande "+({approve:"validée et comptabilisée",reject:"refusée",edit:"modifiée"})[mode]+".");
  }else if(type==="invite"&&own()){
   const args={p_email:v("email"),p_name:v("name"),p_grade:v("grade"),p_permissions:perms()};
   if(v("mode")==="manual")await mutate("rp_manual_invite",args,"Compte manuel autorisé.");
   else{
    state.loading=true;try{
     const code=await rpc("rp_invite",args);
     showModal("Code d’invitation créé",'<div class="notice neutral">Transmets ce code en privé à l’employé. Il devra utiliser l’adresse autorisée sur la page de connexion. Il expire dans 7 jours et ne s’affiche qu’une seule fois.</div><label>Code d’invitation<input id="invite-code" readonly value="'+esc(code)+'"></label><div class="actions">'+btn("Copier le code","copy-code")+btn("Fermer","close-modal","")+'</div>');
     try{await loadData();render();}catch{toast("Invitation créée. Actualise ensuite pour voir le listing.",true);}
    }finally{state.loading=false;}
   }
  }else if(type==="member"&&own())await mutate("rp_update_member",{p_id:v("id"),p_name:v("name"),p_grade:v("grade"),p_permissions:perms(),p_active:v("active")==="true"},"Droits mis à jour.");
  else if(type==="settings"&&own())await mutate("configure",{p_tax:n("tax"),p_initial:v("initial")===null?null:n("initial")},"Paramètres enregistrés.");
  else if(type==="quota-settings"&&own())await mutate("rp_configure_quotas",{p_weapon:v("weapon"),p_ammo:v("ammo"),p_window:v("window")},"Quotas RP enregistrés.");
  else if(type==="close-period"&&own())await mutate("close_period",{p_expected:n("id"),p_expected_tax:n("tax"),p_expected_income:n("income"),p_expected_expenses:n("expenses")},"Période clôturée.");
 }catch(err){toast(errorText(err),true);}finally{if(button?.isConnected)button.disabled=false;}
});
init();
