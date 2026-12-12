(function(){
'use strict';
const URL_SB='https://keiydgyountsuzjybsng.supabase.co';
const KEY_SB='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtlaXlkZ3lvdW50c3V6anlic25nIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI1ODY1MTksImV4cCI6MjA5ODE2MjUxOX0.Cd3TqUBZsNWV00AZGkrElJVmNlWPccDgtl-n95BVwjg';
const DB='agro_intelligence_offline',STORE='dados';let sb=null,ctx=null;
function openDB(){return new Promise((ok,no)=>{let r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'key'});};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
async function get(k){let d=await openDB();return new Promise((ok,no)=>{let r=d.transaction(STORE).objectStore(STORE).get(k);r.onsuccess=()=>ok(r.result?.value??null);r.onerror=()=>no(r.error);});}
async function put(k,v){let d=await openDB();return new Promise((ok,no)=>{let r=d.transaction(STORE,'readwrite').objectStore(STORE).put({key:k,value:v});r.onsuccess=()=>ok();r.onerror=()=>no(r.error);});}
async function all(){let d=await openDB();return new Promise((ok,no)=>{let r=d.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>ok(r.result.map(x=>x.value));r.onerror=()=>no(r.error);});}
function status(m,t=''){let e=document.getElementById('status');if(e){e.textContent=m;e.className='status '+t;}}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function offlineSession(){try{const raw=localStorage.getItem('sb-keiydgyountsuzjybsng-auth-token');return raw?JSON.parse(raw):null;}catch(_){return null;}}
async function init(){
 const cached=await get('contexto');
 if(window.supabase){sb=window.supabase.createClient(URL_SB,KEY_SB,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});}
 let session=null;
 if(sb){const s=await sb.auth.getSession();session=s.data?.session||null;}
 if(!session){const stored=offlineSession();session=stored?.currentSession||stored?.session||null;}
 if(!session){if(navigator.onLine){location.href='../../index.html';return;}throw new Error('Faça login na plataforma com internet pelo menos uma vez antes de iniciar a coleta offline.');}
 if(!navigator.onLine){
  if(!cached)throw new Error('Contexto do cliente ainda não foi armazenado. Abra este módulo com internet antes de ir ao campo.');
  ctx=cached;
 }else{
  const whatsapp=(session.user.email||'').replace(/@app\\.ndvi$/i,'');
  let {data:u,error:ue}=await sb.from('usuarios').select('cliente_id,nome').eq('whatsapp',whatsapp).maybeSingle();if(ue)throw ue;
  let clientId=u?.cliente_id||null,nome=u?.nome||'';
  if(!clientId){const {data:c,error}=await sb.from('clientes').select('id,nome,mod_qualidade').eq('whatsapp',whatsapp).maybeSingle();if(error)throw error;if(c){clientId=c.id;nome=c.nome||'';if(c.mod_qualidade!==true)throw new Error('Módulo Qualidade Agrícola não habilitado.');}}
  if(!clientId)throw new Error('Cliente não identificado.');
  const {data:cli,error:ce}=await sb.from('clientes').select('nome,mod_qualidade').eq('id',clientId).single();if(ce)throw ce;if(cli.mod_qualidade!==true)throw new Error('Módulo Qualidade Agrícola não habilitado.');
  const {data:talhoes,error:te}=await sb.from('talhoes').select('id,codigo_talhao,codigo_bloco,nome_fazenda').eq('cliente_id',clientId).order('codigo_bloco').order('codigo_talhao');if(te)throw te;
  ctx={cliente_id:clientId,nome:cli.nome||nome||'Cliente',talhoes:talhoes||[]};await put('contexto',ctx);
 }
 const n=document.getElementById('cliente-nome');if(n)n.textContent=ctx.nome;
 if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 updateBadge();await sync();await refresh();
 window.addEventListener('online',async()=>{await sync();await refresh();status('Conexão restabelecida. Sincronização concluída quando possível.','ok');});
}
async function updateBadge(){const e=document.getElementById('sync-count');if(e){const n=(await all()).filter(x=>x?.__pending).length;e.textContent=n+' pendente(s)';e.className='pill '+(n?'pending':'');}}
function talhao(id){return ctx?.talhoes?.find(t=>t.id===id);}
function fillTalhoes(){let s=document.getElementById('talhao_id');if(s&&ctx)s.innerHTML='<option value="">Selecione o talhão</option>'+ctx.talhoes.map(t=>'<option value="'+esc(t.id)+'">'+esc([t.codigo_bloco,t.codigo_talhao].filter(Boolean).join(' / '))+'</option>').join('');}
function gps(){return new Promise((ok,no)=>{if(!navigator.geolocation)return no(new Error('GPS não disponível neste dispositivo.'));navigator.geolocation.getCurrentPosition(p=>ok({latitude:p.coords.latitude,longitude:p.coords.longitude}),e=>no(new Error(e.code===1?'Permita o acesso à localização.':'Não foi possível obter GPS. Verifique a localização e tente novamente.')),{enableHighAccuracy:true,timeout:25000,maximumAge:0});});}
async function submit(e){
 e.preventDefault();let f=e.currentTarget,fd=new FormData(f),t=talhao(fd.get('talhao_id'));if(!t)return status('Selecione o talhão.','error');
 const total=+fd.get('gemas_totais'),mec=+fd.get('gemas_danos_mecanicos'),broca=+fd.get('gemas_danos_broca');if(mec+broca>total)return status('Danos não podem superar o total de gemas.','error');
 let b=f.querySelector('[type=submit]');b.disabled=true;
 try{status('Capturando coordenadas GPS…');const p=await gps();const x={local_id:crypto.randomUUID(),cliente_id:ctx.cliente_id,talhao_id:t.id,codigo_bloco:t.codigo_bloco||'',codigo_talhao:t.codigo_talhao,data_avaliacao:fd.get('data_avaliacao'),tipo_plantio:fd.get('tipo_plantio'),profundidade_sulco_cm:+fd.get('profundidade_sulco_cm'),espacamento_m:+fd.get('espacamento_m'),cobricao_cm:+fd.get('cobricao_cm'),gemas_totais:total,gemas_danos_mecanicos:mec,gemas_danos_broca:broca,peso_kg:+fd.get('peso_kg'),latitude:p.latitude,longitude:p.longitude,__pending:true};
 await put('av:'+x.local_id,x);f.reset();document.getElementById('data_avaliacao').value=new Date().toISOString().slice(0,10);status(navigator.onLine?'Avaliação salva localmente. Sincronizando…':'Avaliação salva neste aparelho. Será enviada quando houver internet.','ok');await sync();await refresh();
 }catch(err){status(err.message||String(err),'error');}finally{b.disabled=false;await updateBadge();}
}
async function sync(){
 if(!sb||!navigator.onLine||!ctx)return;
 const pend=(await all()).filter(x=>x?.__pending&&x.cliente_id===ctx.cliente_id);
 for(const x of pend){let p={...x};delete p.__pending;const {error}=await sb.from('avaliacoes_plantio').upsert(p,{onConflict:'local_id'});if(error){status('Registro preservado no aparelho. Falha ao sincronizar: '+error.message,'warn');continue;}x.__pending=false;await put('av:'+x.local_id,x);}
 await updateBadge();
}
async function rows(){
 const local=(await all()).filter(x=>x?.local_id&&x.cliente_id===ctx.cliente_id);
 if(!sb||!navigator.onLine)return local;
 const {data,error}=await sb.from('avaliacoes_plantio').select('*').eq('cliente_id',ctx.cliente_id).order('data_avaliacao',{ascending:false}).limit(5000);
 if(error){status('Exibindo registros locais: '+error.message,'warn');return local;}
 const m=new Map((data||[]).map(x=>[x.local_id,x]));local.forEach(x=>{if(x.__pending||!m.has(x.local_id))m.set(x.local_id,x);});return [...m.values()];
}
function avg(a,k){let v=a.map(x=>Number(x[k])).filter(Number.isFinite);return v.length?v.reduce((s,n)=>s+n,0)/v.length:0;}
function fmt(n,d=2){return Number(n||0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});}
async function refresh(){if(!ctx)return;let r=await rows(),page=document.body.dataset.page;if(page==='lancamentos'){fillTalhoes();let e=document.getElementById('recentes');if(e)e.innerHTML=r.slice(0,8).map(x=>'<tr><td>'+esc(x.data_avaliacao)+'</td><td>'+esc(x.codigo_bloco)+' / '+esc(x.codigo_talhao)+'</td><td>'+esc(x.tipo_plantio)+'</td><td>'+Number(x.gemas_viaveis??x.gemas_totais-x.gemas_danos_mecanicos-x.gemas_danos_broca)+'</td><td>'+(x.__pending?'<span class="pill pending">Pendente</span>':'<span class="pill">Sincronizada</span>')+'</td></tr>').join('')||'<tr><td colspan="5" class="empty">Nenhuma avaliação.</td></tr>';}
 if(page==='resumo')summary(r);if(page==='relatorios')report(r);if(page==='mapa')heat(r);await updateBadge();}
function summary(r){let g={};r.forEach(x=>(g[x.talhao_id]??=[]).push(x));let e=document.getElementById('resumo-talhoes');if(e)e.innerHTML=Object.values(g).map(a=>'<tr><td>'+esc(a[0].codigo_bloco)+' / '+esc(a[0].codigo_talhao)+'</td><td>'+a.length+'</td><td>'+fmt(avg(a,'profundidade_sulco_cm'))+' cm</td><td>'+fmt(avg(a,'espacamento_m'),3)+' m</td><td>'+fmt(avg(a,'cobricao_cm'))+' cm</td><td>'+fmt(avg(a,'gemas_totais'),0)+'</td><td>'+fmt(avg(a,'gemas_viaveis')||avg(a,'gemas_totais')-avg(a,'gemas_danos_mecanicos')-avg(a,'gemas_danos_broca'),0)+'</td><td>'+fmt(avg(a,'peso_kg'))+' kg</td></tr>').join('')||'<tr><td colspan="8" class="empty">Sem avaliações registradas.</td></tr>';[['total-avaliacoes',r.length],['total-talhoes',Object.keys(g).length],['total-pendentes',r.filter(x=>x.__pending).length]].forEach(([id,v])=>{let n=document.getElementById(id);if(n)n.textContent=v;});}
function report(r){let sel=document.getElementById('filtro-talhao');if(sel&&!sel.dataset.ready){sel.innerHTML='<option value="">Todos os talhões</option>'+ctx.talhoes.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.codigo_bloco+' / '+t.codigo_talhao)+'</option>').join('');sel.dataset.ready='1';}let f=sel?.value||'';r=r.filter(x=>!f||x.talhao_id===f);let e=document.getElementById('relatorio-linhas');if(e)e.innerHTML=r.map(x=>'<tr><td>'+esc(x.data_avaliacao)+'</td><td>'+esc(x.codigo_bloco)+' / '+esc(x.codigo_talhao)+'</td><td>'+esc(x.tipo_plantio)+'</td><td>'+fmt(x.profundidade_sulco_cm)+'</td><td>'+fmt(x.espacamento_m,3)+'</td><td>'+fmt(x.cobricao_cm)+'</td><td>'+x.gemas_totais+'</td><td>'+x.gemas_danos_mecanicos+'</td><td>'+x.gemas_danos_broca+'</td><td>'+Number(x.gemas_viaveis??x.gemas_totais-x.gemas_danos_mecanicos-x.gemas_danos_broca)+'</td><td>'+fmt(x.peso_kg)+'</td></tr>').join('')||'<tr><td colspan="11" class="empty">Nenhum registro encontrado.</td></tr>';}
function heat(r){let e=document.getElementById('heatmap');if(!e)return;let p=r.filter(x=>Number.isFinite(+x.latitude)&&Number.isFinite(+x.longitude));let c=document.getElementById('pontos-mapa');if(c)c.textContent=p.length+' pontos georreferenciados';if(!p.length){e.innerHTML='<div class="empty">Sem avaliações georreferenciadas.</div>';return;}let la=p.map(x=>+x.latitude),lo=p.map(x=>+x.longitude),a=Math.min(...la),b=Math.max(...la),c1=Math.min(...lo),d=Math.max(...lo),dy=b-a||.00001,dx=d-c1||.00001;let dots=p.map(x=>{let xx=30+(+x.longitude-c1)/dx*940,yy=30+(b- +x.latitude)/dy*440,v=+(x.gemas_viaveis??x.gemas_totais-x.gemas_danos_mecanicos-x.gemas_danos_broca),pct=x.gemas_totais?v/x.gemas_totais:0,col=pct>=.8?'#4ade80':pct>=.6?'#facc15':'#f87171';return '<circle cx="'+xx+'" cy="'+yy+'" r="19" fill="'+col+'" opacity=".25"/><circle cx="'+xx+'" cy="'+yy+'" r="7" fill="'+col+'"><title>'+esc(x.codigo_talhao)+' | viáveis: '+v+'</title></circle>';}).join('');e.innerHTML='<svg viewBox="0 0 1000 500"><defs><pattern id="g" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#8ab79a" stroke-opacity=".15"/></pattern></defs><rect width="1000" height="500" fill="url(#g)"/>'+dots+'</svg>';}
async function csv(){let r=await rows(),keys=['data_avaliacao','codigo_bloco','codigo_talhao','tipo_plantio','profundidade_sulco_cm','espacamento_m','cobricao_cm','gemas_totais','gemas_danos_mecanicos','gemas_danos_broca','gemas_viaveis','peso_kg','latitude','longitude'],h=['Data','Bloco','Talhão','Plantio','Sulco cm','Espaçamento m','Cobrição cm','Gemas totais','Danos mecânicos','Danos broca','Gemas viáveis','Peso kg','Latitude','Longitude'];let text=[h,...r.map(x=>keys.map(k=>x[k]??''))].map(a=>a.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\\r\\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\\ufeff'+text],{type:'text/csv;charset=utf-8'}));a.download='relatorio_plantio.csv';a.click();URL.revokeObjectURL(a.href);}
window.PlantioAI={submit,csv,refresh};
document.addEventListener('DOMContentLoaded',()=>{let f=document.getElementById('form-avaliacao');if(f)f.addEventListener('submit',submit);let d=document.getElementById('data_avaliacao');if(d)d.value=new Date().toISOString().slice(0,10);document.getElementById('filtro-talhao')?.addEventListener('change',refresh);init().catch(e=>status(e.message||String(e),'error'));});
})();
