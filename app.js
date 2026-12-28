"use strict";
const $=s=>document.querySelector(s), root=$("#root"), modal=$("#modal");
const cfg=window.AMMU_CONFIG||{};
function publicKey(key){if(typeof key!=="string")return false;if(key.startsWith("sb_publishable_"))return true;try{return JSON.parse(atob(key.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="anon";}catch{return false;}}
const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url||"") && !/remplace/i.test(cfg.url||"") && publicKey(cfg.key);
const db=configured&&window.supabase?window.supabase.createClient(cfg.url,cfg.key):null;
const state={user:null,member:null,page:"dashboard",period:null,periods:[],ledger:[],requests:[],stock:[],members:[],invitations:[],audit:[],settings:{tax_rate:0},authMode:"signin",loading:false};
const roles={owner:"Patron",manager:"Copatron",employee:"Employé"};
const pages=[["GESTION", [["dashboard","◈","Tableau de bord"],["sales","↗","Ventes"],["finances","≡","Finances et dépenses"],["stock","▦","Stocks"]]],["ENTREPRISE",[["employees","♟","Employés"],["requests","▤","Déclarations"],["reimbursements","↩","Notes de frais"]]],["COMPTABILITÉ",[["closing","◷","Clôture et taxes"],["history","◴","Historique"],["admin","⚙","Administration"]]]];
const own=()=>state.member?.role==="owner", manager=()=>["owner","manager"].includes(state.member?.role), allowed=p=>manager()?(p!=="admin"||own()):["dashboard","requests","reimbursements"].includes(p);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=v=>new Intl.NumberFormat("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v)||0)+" $";
const cents=v=>Math.round((Number(v)||0)*100);
const date=v=>v?new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short"}).format(new Date(v)):"—";
const shortDate=v=>v?new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"2-digit"}).format(new Date(v)):"—";
const num=v=>Number(v)||0;
const fmtRole=v=>roles[v]||v;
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
 const mine=await db.from("members").select("*").eq("id",state.user.id).maybeSingle();if(mine.error)throw mine.error;if(!mine.data)throw Error("Compte non autorisé ou suspendu.");
 state.member=mine.data;
 if(manager()){
 const [periods,ledger,stock,members,requests,audit,settings,invitations]=await Promise.all([all("periods"),all("ledger"),all("stock"),all("members"),all("requests"),all("audit"),all("settings"),own()?all("invitations","email"):Promise.resolve([])]);
 Object.assign(state,{periods,ledger,stock,members,requests,audit,settings:settings[0]||{tax_rate:0},invitations});
 if(!state.period||!periods.some(p=>p.id===state.period))state.period=active()?.id;
 }else{state.requests=await all("requests");Object.assign(state,{periods:[],ledger:[],stock:[],members:[],audit:[],invitations:[]});}
 if(!allowed(state.page))state.page="dashboard";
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
 const signup=cfg.allowSignup===true&&state.authMode==="signup";
 root.innerHTML='<div class="auth-wrap"><section class="auth-hero">'+brand()+'<div><h1>Comptabilité<br> de l’entreprise.</h1><p>Comptabilité et espace de gestion de l’entreprise Ammu-Nation Sandy Shores, sur FiveM.</p></div><small>FIVEM · ESPACE PRIVÉ</small></section><section class="auth-main"><div><h2>'+ (signup?"Activer mon compte":"Connexion")+'</h2><p class="muted" style="margin-top:9px">'+(signup?"Utilise l’adresse autorisée par le patron.":"Accède à ton espace de travail.")+'</p></div>'+(!db?'<div class="notice">Le site n’est pas encore relié à Supabase. Le patron doit compléter config.js et publier les fichiers.</div>':"")+(message?'<div class="notice">'+esc(message)+'</div>':"")+'<form data-form="auth"><label>Adresse e-mail<input type="email" name="email" required autocomplete="email" placeholder="nom@exemple.fr"></label><label>Mot de passe<input type="password" name="password" minlength="8" required autocomplete="'+(signup?"new-password":"current-password")+'" placeholder="Au moins 8 caractères"></label><button class="btn primary" type="submit" '+(!db?"disabled":"")+'>'+ (signup?"Activer mon accès":"Se connecter")+'</button></form>'+(cfg.allowSignup===true?'<button class="btn ghost" data-action="auth-toggle">'+(signup?"J’ai déjà un compte":"Activer mon compte employé")+'</button>':'<p class="muted">Pas encore de compte ? Contacte le patron pour obtenir ton accès.</p>')+'</section></div>';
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
 root.innerHTML='<div class="shell"><div class="mobile-scrim" data-action="menu-close"></div><aside>'+brand()+pages.map(([name,items])=>{const visible=items.filter(x=>allowed(x[0]));return visible.length?'<div class="nav-group"><div class="nav-label">'+name+'</div>'+visible.map(([id,icon,label])=>'<button class="nav '+(state.page===id?"active":"")+'" data-page="'+id+'" '+(state.page===id?'aria-current="page"':'')+'><span aria-hidden="true">'+icon+'</span>'+label+'</button>').join("")+'</div>':"";}).join("")+'<div class="account"><div class="account-row"><div class="avatar">'+esc(state.member.display_name.slice(0,2).toUpperCase())+'</div><div><strong>'+esc(state.member.display_name)+'</strong><br><small>'+esc(fmtRole(state.member.role))+'</small></div></div>'+btn("Changer mon mot de passe","password","ghost")+btn("Déconnexion","logout","ghost")+'</div></aside><div class="main"><div class="topbar"><button class="btn mobile-toggle" data-action="menu-open" aria-label="Ouvrir le menu">☰</button><div class="crumb">Ammu-Nation / '+esc(title)+'</div><div class="live">Connecté</div>'+btn("↻ Actualiser","refresh","ghost")+'</div><div class="content">'+({dashboard,sales,finances,stock,employees,requests:()=>requestPage("activity"),reimbursements:()=>requestPage("reimbursement"),closing,history,admin}[state.page]||dashboard)()+'</div></div></div>';
}
function chart(rows){
 const today=new Date(),days=Array.from({length:7},(_,i)=>{const d=new Date(today);d.setDate(today.getDate()-6+i);d.setHours(0,0,0,0);return {d,income:0,expense:0};});
 for(const r of rows){const d=new Date(r.created_at);d.setHours(0,0,0,0);const item=days.find(x=>+x.d===+d);if(item)item[r.direction]+=num(r.amount);}
 const max=Math.max(1,...days.flatMap(d=>[d.income,d.expense]));
 return '<div class="legend"><span><i class="dot"></i>Recettes</span><span><i class="dot red"></i>Dépenses</span></div><div class="chart">'+days.map(d=>'<div class="chart-day" title="'+esc(shortDate(d.d)+': '+money(d.income)+' de recettes, '+money(d.expense)+' de dépenses')+'"><div class="bar" style="height:'+Math.max(1,d.income/max*95)+'%"></div><div class="bar expense" style="height:'+Math.max(1,d.expense/max*95)+'%"></div></div>').join("")+'</div><div class="chart-labels">'+days.map(d=>'<span>'+shortDate(d.d)+'</span>').join("")+'</div>';
}
function ledgerTable(rows,limit){return table(["Date","Description","Catégorie","Montant","Auteur"],[...rows].reverse().slice(0,limit||rows.length).map(e=>[esc(date(e.created_at)),'<div class="wrap">'+esc(e.description)+'</div>',esc(e.category),signed(e),esc(e.actor_name)]),"Aucune écriture comptable pour cette période.");}
function dashboard(){
 if(!manager()){
 const mine=state.requests, pending=mine.filter(r=>r.status==="pending"), approved=mine.filter(r=>r.status==="approved");
 return header("Bienvenue, "+state.member.display_name,"Ton espace personnel Ammu-Nation.",btn("Nouvelle déclaration","request:activity")+btn("Note de frais","request:reimbursement",""))+'<div class="kpis">'+kpi("Demandes en attente",pending.length,"◷","",true)+kpi("Demandes validées",approved.length,"✓","positive")+kpi("Activités comptabilisées",money(approved.filter(r=>r.kind==="activity").reduce((n,r)=>n+num(r.approved_amount),0)),"↗","positive")+kpi("Remboursements comptabilisés",money(approved.filter(r=>r.kind==="reimbursement").reduce((n,r)=>n+num(r.approved_amount),0)),"↩")+'</div>'+panel("Mes dernières demandes",requestTable([...mine].reverse().slice(0,8),false));
 }
 const p=active(),t=totals(p),rows=rowsFor(p),pending=state.requests.filter(r=>r.status==="pending").length,sales=rows.filter(r=>r.category==="Vente RP");
 return header("Tableau de bord","Comptabilité de l’entreprise · Période #"+(p?.id||"—")+" en cours",btn("+ Nouvelle vente","sale")+btn("+ Écriture","entry",""))+'<div class="kpis">'+kpi("Solde entreprise",money(t.balance),"◈",t.balance<0?"negative":"",true)+kpi("Chiffre d’affaires et recettes",money(t.income),"↗","positive")+kpi("Dépenses",money(t.expenses),"↘","negative")+kpi("Bénéfice net comptabilisé",money(t.profit),"▥",t.profit<0?"negative":"positive")+'</div><div class="two-cols">'+panel("Activité des 7 derniers jours",chart(rows))+panel("Synthèse de la période",'<div>'+meta("Solde d’ouverture",money(p?.opening_balance))+meta("Ventes enregistrées",sales.length)+meta("Demandes à traiter",pending)+meta("Taxe estimée à la clôture",money(t.tax))+'</div><div class="summary-total"><span>Résultat après taxe estimée</span><strong class="'+(t.profit-t.tax<0?"negative":"positive")+'">'+money(t.profit-t.tax)+'</strong></div>',btn("Voir les taxes","goto:closing","ghost"))+'</div>'+panel("Dernières opérations",ledgerTable(rows,8),btn("Toutes les finances","goto:finances","ghost"));
}
function finances(){
 const t=totals(),rows=rowsFor();
 return header("Finances et dépenses","Toutes les entrées et sorties d’argent.",periodControl()+btn("+ Nouvelle écriture","entry")+btn("Exporter CSV","export",""))+'<div class="kpis">'+kpi("Solde d’ouverture",money(selected()?.opening_balance),"◈","",true)+kpi("Recettes",money(t.income),"↗","positive")+kpi("Dépenses",money(t.expenses),"↘","negative")+kpi("Solde de période",money(t.balance),"=",t.balance<0?"negative":"positive")+'</div>'+panel("Journal comptable",'<div class="notice neutral">Les écritures sont conservées. Pour corriger une erreur, ajoute une contre-écriture et précise le motif.</div>'+ledgerTable(rows));
}
function sales(){
 const rows=rowsFor().filter(r=>r.category==="Vente RP"),sum=rows.reduce((n,r)=>n+cents(r.amount),0)/100;
 return header("Ventes","Enregistre et consulte tes ventes en jeu.",periodControl()+btn("+ Enregistrer une vente","sale"))+'<div class="kpis">'+kpi("Total des ventes",money(sum),"↗","positive",true)+kpi("Transactions",rows.length,"≡")+kpi("Quantités vendues",rows.reduce((n,r)=>n+num(r.quantity),0),"▦")+kpi("Panier moyen",money(rows.length?sum/rows.length:0),"◈")+'</div>'+panel("Journal des ventes",table(["Date","Description","Quantité","Total","Auteur"],[...rows].reverse().map(r=>[esc(date(r.created_at)),'<div class="wrap">'+esc(r.description)+'</div>',esc(r.quantity),signed(r),esc(r.actor_name)]),"Aucune vente enregistrée."));
}
function stock(){
 return header("Stocks","Inventaire interne des articles RP.",btn("+ Nouvel article","add-stock"))+panel("Catalogue et quantités",'<div class="notice neutral">Une modification de stock n’est pas une dépense. Enregistre séparément les achats. Une vente liée à un article déduit automatiquement sa quantité.</div>'+table(["Article","Quantité","Prix unitaire","Action"],state.stock.map(s=>['<strong>'+esc(s.name)+'</strong>',tag(s.quantity,s.quantity===0?"bad":s.quantity<5?"wait":"ok"),esc(money(s.unit_price)),btn("Ajuster","stock:"+s.id,"small")]),"Aucun article. Ajoute tes produits RP."));
}
function employees(){
 return header("Employés","Membres et rémunérations comptabilisées.",own()?btn("Autoriser un employé","invite"):"")+panel("Équipe",table(["Nom","Grade","État","Activités comptabilisées","Remboursements","Action"],state.members.map(m=>{const r=state.requests.filter(r=>r.member_id===m.id&&r.status==="approved"&&r.period_id===active()?.id);return ['<strong>'+esc(m.display_name)+'</strong>',esc(fmtRole(m.role)),tag(m.active?"Actif":"Suspendu",m.active?"ok":"bad"),esc(money(r.filter(x=>x.kind==="activity").reduce((n,x)=>n+num(x.approved_amount),0))),esc(money(r.filter(x=>x.kind==="reimbursement").reduce((n,x)=>n+num(x.approved_amount),0))),own()&&m.role!=="owner"?btn("Modifier","member:"+m.id,"small"):"—"];}),"Aucun membre."));
}
function requestTable(rows,review=true){
 return table(["Date","Employé","Objet / détails","Demandé","Comptabilisé","Statut","Action"],rows.map(r=>[esc(date(r.created_at)),esc(r.member_name),'<div class="wrap"><strong>'+esc(r.title)+'</strong><br><small>'+esc(r.details)+'</small></div>',esc(money(r.amount)),r.approved_amount===null?"—":esc(money(r.approved_amount)),statusTag(r.status),review&&manager()&&r.status==="pending"&&(own()||r.member_id!==state.member.id)?btn("Traiter","review:"+r.id,"small"):"—"]),"Aucune demande.");
}
function requestPage(kind){
 const isWork=kind==="activity",rows=state.requests.filter(r=>r.kind===kind);
 return header(isWork?"Déclarations d’activité":"Notes de frais",isWork?"Déclare le travail réalisé et suis sa validation.":"Dépose les dépenses personnelles à rembourser.",btn(isWork?"+ Déclaration":"+ Note de frais","request:"+kind))+'<div class="kpis">'+kpi("En attente",rows.filter(r=>r.status==="pending").length,"◷","",true)+kpi("Validées",rows.filter(r=>r.status==="approved").length,"✓","positive")+kpi("Refusées",rows.filter(r=>r.status==="rejected").length,"×","negative")+kpi("Total comptabilisé",money(rows.filter(r=>r.status==="approved").reduce((n,r)=>n+num(r.approved_amount),0)),"◈")+'</div>'+panel("Demandes en attente",requestTable([...rows].reverse().filter(r=>r.status==="pending")))+panel("Demandes traitées",requestTable([...rows].reverse().filter(r=>r.status!=="pending")));
}
function closing(){
 const p=active(),t=totals(p),pending=state.requests.filter(r=>r.period_id===p?.id&&r.status==="pending").length;
 return header("Clôture et fiscalité","Bilan, taxes et report du solde.")+'<div class="two-cols equal-cols">'+panel("Période #"+p?.id+' en cours','<div>'+meta("Début de période",date(p?.opened_at))+meta("Solde d’ouverture",money(p?.opening_balance))+meta("Recettes",money(t.income))+meta("Dépenses",money(t.expenses))+meta("Bénéfice avant taxe",money(t.profit))+meta("Taux de taxe",state.settings.tax_rate+" %")+meta("Taxe estimée",money(t.tax))+'</div><div class="summary-total"><span>Solde après taxe / report</span><strong>'+money(t.balance-t.tax)+'</strong></div>'+(own()?(pending?'<div class="notice">Il reste '+pending+' demande(s) à traiter avant la clôture.</div>':btn("Clôturer la période","close-period")):""))+panel("Fonctionnement",'<div class="row-text muted">La taxe est calculée sur le bénéfice positif de la période. À la clôture, elle devient une dépense et le solde de fin est reporté dans la période suivante. Les demandes doivent être traitées avant de clôturer.</div>'+meta("Résultat estimé après taxe",money(t.profit-t.tax))+(own()?btn("Paramétrer la taxe","goto:admin",""):""))+'</div>'+panel("Semaines archivées",table(["Période","Ouverture","Clôture","Recettes","Dépenses","Taxe","Bénéfice net","Solde reporté"],[...state.periods].reverse().filter(p=>p.closed_at).map(p=>[esc("#"+p.id),esc(date(p.opened_at)),esc(date(p.closed_at)),esc(money(p.income)),esc(money(p.expenses)),esc(money(p.tax)),'<strong class="'+(num(p.income)-num(p.expenses)<0?"negative":"positive")+'">'+esc(money(num(p.income)-num(p.expenses)))+'</strong>',esc(money(p.closing_balance))]),"Aucune période clôturée."));
}
function history(){return header("Historique","Traçabilité des actions importantes.")+panel("Journal d’audit",table(["Date","Auteur","Action","Détails"],[...state.audit].reverse().map(a=>[esc(date(a.created_at)),esc(a.actor_name),esc(a.action),'<div class="wrap">'+esc(a.details)+'</div>']),"Aucune opération enregistrée."));}
function admin(){
 const initialAllowed=!state.ledger.length&&!state.periods.some(p=>p.closed_at);
 return header("Administration","Configuration et accès au site.",btn("+ Autoriser un compte","invite"))+'<div class="two-cols equal-cols">'+panel("Paramètres comptables",'<form class="form-grid" data-form="settings">'+field("Taux de taxe (%)","tax",{type:"number",min:0,max:100,step:"0.01",value:state.settings.tax_rate})+(initialAllowed?field("Solde initial ($)","initial",{type:"number",min:-999999999999.99,max:999999999999.99,step:"0.01",value:active()?.opening_balance}):'<div class="notice neutral">Solde initial verrouillé après la première écriture.</div>')+'<div class="wide"><small>Le taux est appliqué au bénéfice positif lors de la clôture. Aucun taux RP n’est imposé par défaut.</small></div><div class="actions"><button class="btn primary" type="submit">Enregistrer</button></div></form>')+panel("Accès et sécurité",'<div class="row-text muted">Autorise l’adresse e-mail de chaque employé ici, puis crée son compte dans Supabase → Authentication → Users. Le patron peut suspendre les accès dans Employés.</div>'+meta("Comptes actifs",state.members.filter(m=>m.active).length)+meta("Autorisations en attente",state.invitations.length)+btn("Gérer les membres","goto:employees",""))+'</div>'+panel("Autorisations en attente",table(["Adresse e-mail","Nom","Grade","Action"],state.invitations.map(i=>[esc(i.email),esc(i.display_name),esc(fmtRole(i.role)),btn("Annuler","cancel-invite:"+i.email,"small")]),"Aucune autorisation en attente."));
}
function exportCSV(){
 const cell=v=>{let s=String(v??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const rows=rowsFor(),data=[["Date","Type","Catégorie","Description","Montant RP","Auteur"],...rows.map(r=>[date(r.created_at),r.direction==="income"?"Recette":"Dépense",r.category,r.description,String(r.amount).replace(".",","),r.actor_name])];
 const url=URL.createObjectURL(new Blob(["\ufeff"+data.map(r=>r.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="ammunation-finances-periode-"+selected()?.id+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function inputVal(form,name){return new FormData(form).get(name);}
const int=(form,name)=>Number(inputVal(form,name));
function go(page){if(allowed(page)){state.page=page;if(["finances","sales"].includes(page))state.period=active()?.id;render();}}
async function mutate(name,args,message){
 if(state.loading)return;
 state.loading=true;let saved=false;
 try{await rpc(name,args);saved=true;if(modal.open)modal.close();await loadData();render();toast(message);}
 catch(e){toast(saved?"Opération enregistrée, mais l’actualisation a échoué. Clique sur Actualiser.":errorText(e),true);}
 finally{state.loading=false;}
}
function action(a){
 if(a==="auth-toggle"&&cfg.allowSignup===true){state.authMode=state.authMode==="signin"?"signup":"signin";authView();return;}
 if(a==="close-modal"){modal.close();return;}
 if(!state.member)return;
 if(a==="menu-open"||a==="menu-close"){$(".shell")?.classList.toggle("menu-open",a==="menu-open");return;}
 if(a==="logout"){db.auth.signOut().then(({error})=>{if(error)toast(errorText(error),true);else{state.user=null;state.member=null;state.page="dashboard";state.period=null;authView();}});return;}
 if(a==="refresh"){if(state.loading)return;state.loading=true;loadData().then(()=>{render();toast("Données actualisées.");}).catch(e=>toast(errorText(e),true)).finally(()=>state.loading=false);return;}
 if(a.startsWith("goto:")){go(a.slice(5));return;}
 if(a==="export"&&manager()){exportCSV();return;}
 if(a==="password"){showModal("Changer mon mot de passe",'<form class="form-grid" data-form="password"><label class="wide">Nouveau mot de passe (12 caractères minimum)<input type="password" name="password" required minlength="12" autocomplete="new-password"></label><label class="wide">Confirmation<input type="password" name="confirm" required minlength="12" autocomplete="new-password"></label>'+submit("Changer le mot de passe")+'</form>');return;}
 if(a==="entry"&&manager()){
 showModal("Nouvelle écriture",form("entry",field("Type","direction",{options:[["income","Recette"],["expense","Dépense"]]})+field("Catégorie","category",{options:[["Autre recette","Autre recette"],["Achat de stock","Achat de stock"],["Salaire","Salaire"],["Prime","Prime"],["Fournitures","Fournitures"],["Frais d’entreprise","Frais d’entreprise"],["Correction","Correction"],["Autre dépense","Autre dépense"]]})+field("Description / justificatif","description",{wide:true,maxlength:250})+amt(),"Comptabiliser"));return;
 }
 if(a==="sale"&&manager()){
 showModal("Enregistrer une vente RP",form("sale",field("Article du stock (facultatif)","stock",{options:[["","Vente libre / sans déduction de stock"],...state.stock.map(s=>[s.id,s.name+" · "+s.quantity+" en stock"])] ,required:false,wide:true})+field("Description de la vente","description",{maxlength:250,wide:true})+field("Quantité","quantity",{type:"number",min:1,max:10000000,step:1,value:1})+amt("Total de la vente ($)"),"Enregistrer la vente"));return;
 }
 if(a==="add-stock"&&manager()){
 showModal("Nouvel article RP",form("add-stock",field("Nom de l’article","name",{wide:true,maxlength:100})+field("Quantité disponible","quantity",{type:"number",min:0,max:10000000,step:1,value:0})+amt("Prix unitaire ($)","price","0",0),"Créer l’article"));return;
 }
 if(a.startsWith("stock:")&&manager()){
 const s=state.stock.find(x=>x.id===Number(a.slice(6)));if(!s)return;
 showModal("Ajuster le stock",'<p class="muted">'+esc(s.name)+' · quantité actuelle : '+s.quantity+'</p>'+form("adjust-stock",'<input type="hidden" name="id" value="'+s.id+'">'+field("Variation (+ entrée / − sortie)","delta",{type:"number",min:-s.quantity,max:10000000-s.quantity,step:1,value:0})+amt("Prix unitaire ($)","price",s.unit_price,0)+field("Motif","reason",{wide:true,maxlength:250}),"Enregistrer"));return;
 }
 if(a.startsWith("request:")){
 const kind=a.slice(8);if(!["activity","reimbursement"].includes(kind))return;
 showModal(kind==="activity"?"Nouvelle déclaration":"Nouvelle note de frais",form("request",'<input type="hidden" name="kind" value="'+kind+'">'+field("Objet","title",{wide:true,maxlength:140})+field("Détails / justificatif (lien ou référence)","details",{textarea:true,required:false,wide:true})+amt(kind==="activity"?"Rémunération demandée ($)":"Montant à rembourser ($)","amount","0",0),"Envoyer la demande"));return;
 }
 if(a.startsWith("review:")&&manager()){
 const r=state.requests.find(x=>x.id===Number(a.slice(7)));if(!r)return;
 showModal("Traiter la demande",'<div class="notice neutral"><strong>'+esc(r.member_name)+' — '+esc(r.title)+'</strong><p>'+esc(r.details)+'</p><p style="margin-top:8px">Demandé : '+money(r.amount)+'</p></div><form class="form-grid" data-form="review"><input type="hidden" name="id" value="'+r.id+'">'+amt("Montant à comptabiliser ($)","amount",r.amount,0)+'<div class="wide"><small>Valider enregistre une dépense unique pour ce montant. Le paiement RP reste manuel dans le jeu.</small></div><div class="actions"><button type="button" class="btn danger" data-action="reject:'+r.id+'">Refuser</button><button type="submit" class="btn primary">Valider et comptabiliser</button></div></form>');return;
 }
 if(a.startsWith("reject:")&&manager()){
 const id=Number(a.slice(7));if(confirm("Refuser cette demande sans impact comptable ?"))mutate("review_request",{p_id:id,p_approve:false,p_amount:0},"Demande refusée.");return;
 }
 if(a==="invite"&&own()){
 showModal("Autoriser un employé",form("invite",field("Nom RP","name",{maxlength:80,wide:true})+field("Adresse e-mail","email",{type:"email",maxlength:254,wide:true})+field("Grade","role",{options:[["employee","Employé"],["manager","Copatron"]],wide:true})+'<div class="wide notice neutral">Crée ensuite le compte correspondant dans Supabase → Authentication → Users. L’employé pourra changer son mot de passe depuis son espace.</div>',"Autoriser"));return;
 }
 if(a.startsWith("cancel-invite:")&&own()){
 const email=a.slice(14);if(confirm("Annuler l’autorisation pour "+email+" ?"))mutate("cancel_invitation",{p_email:email},"Autorisation annulée.");return;
 }
 if(a.startsWith("member:")&&own()){
 const m=state.members.find(x=>x.id===a.slice(7));if(!m||m.role==="owner")return;
 showModal("Modifier le membre",form("member",'<input type="hidden" name="id" value="'+esc(m.id)+'">'+field("Nom RP","name",{value:m.display_name,wide:true,maxlength:80})+field("Grade","role",{options:[["employee","Employé"],["manager","Copatron"]],value:m.role})+field("Accès","active",{options:[["true","Actif"],["false","Suspendu"]],value:String(m.active)}),"Enregistrer"));return;
 }
 if(a==="close-period"&&own()){
 const p=active(),t=totals(p);if(!p)return;
 showModal("Confirmer la clôture",'<div class="notice">Cette action archive définitivement la période #'+p.id+' et ouvre la suivante. Vérifie les montants avant de confirmer.</div><div>'+meta("Recettes",money(t.income))+meta("Dépenses hors taxe",money(t.expenses))+meta("Taxe à débiter",money(t.tax))+meta("Solde à reporter",money(t.balance-t.tax))+'</div>'+form("close-period",'<input type="hidden" name="id" value="'+p.id+'"><input type="hidden" name="tax" value="'+t.tax+'"><input type="hidden" name="income" value="'+t.income+'"><input type="hidden" name="expenses" value="'+t.expenses+'">',"Clôturer définitivement"));return;
 }
}
document.addEventListener("click",e=>{const target=e.target.closest("[data-action],[data-page]");if(!target)return;if(target.dataset.page){go(target.dataset.page);return;}action(target.dataset.action);});
document.addEventListener("change",e=>{
 if(e.target.id==="period-select"){state.period=Number(e.target.value);render();return;}
 const f=e.target.closest('form[data-form="sale"]');
 if(f&&["stock","quantity"].includes(e.target.name)){const s=state.stock.find(x=>x.id===Number(f.elements.stock.value));if(s){if(e.target.name==="stock")f.elements.description.value=s.name;f.elements.amount.value=(num(s.unit_price)*Number(f.elements.quantity.value)).toFixed(2);}}
});
document.addEventListener("submit",async e=>{
 const f=e.target;if(!f.matches("form[data-form]"))return;e.preventDefault();if(state.loading)return;
 const type=f.dataset.form,v=n=>inputVal(f,n),n=k=>int(f,k),button=f.querySelector('button[type="submit"]');
 if(button)button.disabled=true;
 try{
 if(type==="auth"){
   state.loading=true;try{
    if(cfg.allowSignup===true&&state.authMode==="signup"){
     const {data,error}=await db.auth.signUp({email:v("email"),password:v("password"),options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;
     if(data.session)await startSession(data.user);else{state.authMode="signin";authView("Si l’adresse est valide, confirme ton compte par e-mail, puis connecte-toi.");}
    }else{
      const {data,error}=await db.auth.signInWithPassword({email:v("email"),password:v("password")});if(error)throw error;await startSession(data.user);
    }
   }catch(err){toast(errorText(err),true);}finally{state.loading=false;}return;
 }
 if(!state.member)return;
 if(type==="password"){
   if(v("password")!==v("confirm")){toast("Les mots de passe ne correspondent pas.",true);return;}
   state.loading=true;try{const {error}=await db.auth.updateUser({password:v("password")});if(error)throw error;modal.close();toast("Mot de passe modifié.");}catch(err){toast(errorText(err),true);}finally{state.loading=false;}
 }
 else if(type==="entry"&&manager())await mutate("add_entry",{p_direction:v("direction"),p_category:v("category"),p_description:v("description"),p_amount:n("amount")},"Écriture enregistrée.");
 else if(type==="sale"&&manager())await mutate("record_sale",{p_description:v("description"),p_amount:n("amount"),p_stock_id:v("stock")?n("stock"):null,p_quantity:n("quantity")},"Vente comptabilisée.");
 else if(type==="add-stock"&&manager())await mutate("create_stock",{p_name:v("name"),p_qty:n("quantity"),p_price:n("price")},"Article créé.");
 else if(type==="adjust-stock"&&manager())await mutate("adjust_stock",{p_id:n("id"),p_delta:n("delta"),p_price:n("price"),p_reason:v("reason")},"Stock ajusté.");
 else if(type==="request")await mutate("submit_request",{p_kind:v("kind"),p_title:v("title"),p_details:v("details"),p_amount:n("amount")},"Demande envoyée.");
 else if(type==="review"&&manager())await mutate("review_request",{p_id:n("id"),p_approve:true,p_amount:n("amount")},"Demande validée et comptabilisée.");
 else if(type==="invite"&&own())await mutate("invite_member",{p_email:v("email"),p_name:v("name"),p_role:v("role")},"Adresse autorisée.");
 else if(type==="member"&&own())await mutate("set_member",{p_id:v("id"),p_role:v("role"),p_active:v("active")==="true",p_name:v("name")},"Membre modifié.");
 else if(type==="settings"&&own())await mutate("configure",{p_tax:n("tax"),p_initial:v("initial")===null?null:n("initial")},"Paramètres enregistrés.");
 else if(type==="close-period"&&own()){await mutate("close_period",{p_expected:n("id"),p_expected_tax:n("tax"),p_expected_income:n("income"),p_expected_expenses:n("expenses")},"Période clôturée.");state.period=active()?.id;}
 }finally{if(button.isConnected)button.disabled=false;}
});
init();
