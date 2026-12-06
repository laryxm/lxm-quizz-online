const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
class Fault extends Error{constructor(message,status=400){super(message);this.status=status}}
const token=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const qReady=(q,assets)=>q.enabled!==false&&typeof q.answer==='string'&&q.answer.trim()&&(q.youtube?.id||(q.images||[q.audio].filter(Boolean)).every(p=>assets.has('/'+p)));
const getCurrent=room=>room.bank.find(q=>q.id===room.state.questionId);
const validCode=code=>/^\d{6}$/.test(code);
function publicQuestion(q,reveal,date){if(!q)return null;const {id,block,text,options,images,audio,presentation}=q;const result={id,block,text,options:options||[],images:images||[],hasAudio:!!audio,presentation};if(reveal){result.answer=displayAnswer(q,date);result.credit=q.credit||''}return result}
function displayAnswer(q,date){if(q.answer==='date')return Math.round((Date.UTC(2026,11,12)-Date.parse(date+'T00:00:00Z'))/86400000)+' dias';const idx='ABC'.indexOf(q.answer);return q.answer?.length===1&&idx>=0&&q.options?.[idx]?q.answer+' · '+q.options[idx]:q.answer}
async function body(req){if(Number(req.headers.get('content-length')||0)>24000)throw new Fault('Pedido muito grande.',413);const raw=await req.text();if(raw.length>24000)throw new Fault('Pedido muito grande.',413);try{return JSON.parse(raw||'{}')}catch{throw new Fault('Dados inválidos.')}}
async function loadRoom(db,code){if(!validCode(code))throw new Fault('O código tem seis números.');const row=await db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first();if(!row||row.expires_at<Date.now())throw new Fault('Sala não encontrada ou expirada. Peça um novo código.',404);return {...row,bank:JSON.parse(row.bank),state:JSON.parse(row.state)}}
async function identity(req,db,room){const value=req.headers.get('authorization')||'';if(!value.startsWith('Bearer ')||value.length>150)throw new Fault('Entre na sala para continuar.',401);const key=await hash(value.slice(7));if(key===room.host_hash)return {role:'host'};const p=await db.prepare('SELECT id,name FROM players WHERE room_id=? AND token_hash=?').bind(room.id,key).first();if(!p)throw new Fault('Sua entrada expirou. Entre novamente.',401);return {role:'player',...p}}
async function snapshot(db,room,who,assets,publicOrigin){
 const s=room.state,reveal=['revealed','finished'].includes(s.phase),q=getCurrent(room),visibleRound=reveal?s.round:s.round-1;
 const players=(await db.prepare('SELECT p.id,p.name,COALESCE(SUM(CASE WHEN a.round<=? THEN a.points ELSE 0 END),0) AS score FROM players p LEFT JOIN answers a ON a.player_id=p.id AND a.room_id=p.room_id WHERE p.room_id=? GROUP BY p.id ORDER BY score DESC,p.joined_at ASC').bind(visibleRound,room.id).all()).results;
 const answers=(await db.prepare('SELECT a.id,a.player_id,a.text,a.correct,a.points,a.created_at,p.name FROM answers a JOIN players p ON p.id=a.player_id WHERE a.room_id=? AND a.round=? ORDER BY a.id').bind(room.id,s.round).all()).results;
 const mine=answers.find(a=>a.player_id===who.id);
 const response={code:room.code,role:who.role,playerId:who.id||null,version:room.version,phase:s.phase,round:s.round,serverTime:Date.now(),duration:s.duration,deadline:s.deadline,remaining:s.remaining,block:s.block,question:publicQuestion(q,reveal,s.date),players,answerCount:answers.length,mine:mine?{text:mine.text,position:answers.findIndex(a=>a.id===mine.id)+1,...(reveal?{correct:!!mine.correct,points:mine.points}:{})}:null};
 if(who.role==='host'){
  response.responses=answers.map((a,i)=>({playerId:a.player_id,name:a.name,text:a.text,position:i+1,...(reveal?{correct:!!a.correct,points:a.points}:{})}));
  response.sharePath='/?sala='+room.code;response.shareUrl=publicOrigin?publicOrigin+response.sharePath:null;
  response.questions=room.bank.map(q=>({id:q.id,block:q.block,text:q.text,ready:qReady(q,assets),used:s.used.includes(q.id)}));
  response.audio=q?.audio?{local:assets.has('/'+q.audio)?q.audio:null,youtube:q.youtube?.id||null,start:Number(q.start)||0,duration:Number(q.duration)||5}:null;
 }
 return response;
}
function nextQuestion(room,assets,block){const s=room.state;return room.bank.find(q=>q.block!==5&&(block==='all'||q.block===Number(block))&&qReady(q,assets)&&!s.used.includes(q.id))}
function setQuestion(room,q){const s=room.state;if(!q)throw new Fault('Não há perguntas inéditas prontas neste bloco. Escolha outro.');s.questionId=q.id;s.round++;s.phase='active';s.startedAt=Date.now();s.deadline=s.startedAt+s.duration*1000;s.remaining=s.duration*1000;if(!s.used.includes(q.id))s.used.push(q.id)}
// Decisão autoritativa no servidor: termina por prazo ou quando todos responderam.
async function maybeReveal(db,room){
 if(!['active','paused'].includes(room.state.phase))return;
 const now=Date.now();
 const result=await db.prepare("UPDATE rooms SET state=json_set(state,'$.phase','revealed','$.remaining',CASE WHEN json_extract(state,'$.phase')='active' THEN MAX(0,json_extract(state,'$.deadline')-?) ELSE json_extract(state,'$.remaining') END,'$.deadline',0),version=version+1 WHERE id=? AND json_extract(state,'$.round')=? AND json_extract(state,'$.phase') IN ('active','paused') AND ((json_extract(state,'$.phase')='active' AND json_extract(state,'$.deadline')<=?) OR ((SELECT COUNT(*) FROM players WHERE room_id=?)>0 AND (SELECT COUNT(*) FROM answers WHERE room_id=? AND round=?) >= (SELECT COUNT(*) FROM players WHERE room_id=?)))").bind(now,room.id,room.state.round,now,room.id,room.id,room.state.round,room.id).run();
 if(result.meta.changes){const fresh=await db.prepare('SELECT state,version FROM rooms WHERE id=?').bind(room.id).first();room.state=JSON.parse(fresh.state);room.version=fresh.version}
}
export function createAPI(bank,assetPaths){const assets=new Set(assetPaths);return async function api(req,env){
 try{
  if(!env.DB)throw new Fault('A sala ainda está sendo preparada. Tente em instantes.',503);
  const db=env.DB,url=new URL(req.url),parts=url.pathname.split('/').filter(Boolean);
  if(!['GET','POST'].includes(req.method))throw new Fault('Método não permitido.',405);
  if(req.method==='POST'&&req.headers.get('origin')&&req.headers.get('origin')!==url.origin)throw new Fault('Origem não permitida.',403);
  if(url.pathname==='/api/rooms'&&req.method==='POST'){
   const b=await body(req);const date=/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')?b.date:'2026-12-06';if(!Number.isFinite(Date.parse(date+'T00:00:00Z')))throw new Fault('Escolha uma data válida.');
   const hostKey=token(),id=crypto.randomUUID(),now=Date.now();const duration=[15,30,60,90].includes(Number(b.duration))?Number(b.duration):30;
   const state={phase:'lobby',questionId:null,round:0,used:[],deadline:0,remaining:duration*1000,duration,date,block:'all',startedAt:0,lastAction:null};
   let code;for(let i=0;i<5;i++){const n=crypto.getRandomValues(new Uint32Array(1))[0];code=String(100000+(n%900000));try{await db.prepare('INSERT INTO rooms(id,code,host_hash,bank,state,version,created_at,expires_at) VALUES(?,?,?,?,?,0,?,?)').bind(id,code,await hash(hostKey),JSON.stringify(bank),JSON.stringify(state),now,now+3*86400000).run();break}catch(e){if(i===4)throw e;code=null}}
   if(!code)throw new Fault('Não foi possível criar a sala. Tente novamente.',503);
   return json({code,token:hostKey,role:'host'},201);
  }
  if(parts[0]!=='api'||parts[1]!=='rooms'||!parts[2])throw new Fault('Rota não encontrada.',404);
  const room=await loadRoom(db,parts[2]);
  if(parts[3]==='join'&&req.method==='POST'){
   if(room.state.phase==='finished')throw new Fault('Essa partida já terminou. Peça uma nova sala.');
   const b=await body(req),name=String(b.name||'').trim().replace(/\s+/g,' ');if(name.length<2||name.length>24)throw new Fault('Use um nome entre 2 e 24 caracteres.');
   const nameKey=name.toLocaleLowerCase('pt-BR'),playerKey=token(),pid=crypto.randomUUID();
   const duplicate=await db.prepare('SELECT id FROM players WHERE room_id=? AND name_key=?').bind(room.id,nameKey).first();if(duplicate)throw new Fault('Esse nome já está na sala. Acrescente seu sobrenome.',409);
   try{const result=await db.prepare('INSERT INTO players(id,room_id,name,name_key,token_hash,joined_at) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM players WHERE room_id=?)<50').bind(pid,room.id,name,nameKey,await hash(playerKey),Date.now(),room.id).run();if(!result.meta.changes)throw new Fault('Sala cheia: limite de 50 participantes.',409)}catch(e){if(e instanceof Fault)throw e;throw new Fault('Esse nome acabou de entrar na sala. Escolha outro.',409)}
   return json({code:room.code,token:playerKey,role:'player',playerId:pid},201);
  }
  const who=await identity(req,db,room);
  await maybeReveal(db,room);
  if(req.method==='GET'&&!parts[3])return json(await snapshot(db,room,who,assets,env.PUBLIC_ORIGIN||url.origin));
  if(parts[3]==='bank'){
   if(who.role!=='host')throw new Fault('Só a apresentadora acessa o gabarito.',403);
   if(req.method==='GET')return json({questions:room.bank});
   const b=await body(req),q=room.bank.find(q=>q.id===b.questionId),patch=b.patch||{};
   if(!q)throw new Fault('Pergunta não encontrada.',404);
   if(room.state.phase==='active')throw new Fault('Pause ou revele a pergunta antes de editar.');
   const text=String(patch.text||'').trim(),answer=String(patch.answer??'').trim();if(!text||text.length>700||answer.length>800)throw new Fault('Confira o texto e o tamanho da pergunta e da resposta.');
   const options=Array.isArray(patch.options)?patch.options.map(x=>String(x).trim()):q.options;
   if(options.length!==q.options.length||options.some(x=>!x||x.length>250))throw new Fault('Alternativas inválidas.');
   if(options.length&&answer&&!/^[ABC]$/.test(answer))throw new Fault('Use A, B ou C como gabarito.');
   Object.assign(q,{text,answer:q.answer==='date'?'date':answer,options,enabled:patch.enabled!==false});
   const result=await db.prepare('UPDATE rooms SET bank=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(room.bank),room.id,room.version).run();if(!result.meta.changes)throw new Fault('O painel mudou. Tente salvar novamente.',409);return json({saved:true});
  }
  if(parts[3]==='answer'&&req.method==='POST'){
   if(who.role!=='player')throw new Fault('A apresentadora não participa pelo painel.',403);
   const b=await body(req),s=room.state,q=getCurrent(room);if(s.phase!=='active'||!s.deadline||Date.now()>=s.deadline)throw new Fault('A resposta está fechada. Aguarde a próxima pergunta.',409);
   if(Number(b.round)!==s.round||b.questionId!==q?.id)throw new Fault('A pergunta mudou. Aguarde a atualização.',409);
   const text=String(b.answer||'').trim();if(!text||text.length>200)throw new Fault('Escreva uma resposta de até 200 caracteres.');
   if(q.options.length&&!/^[ABC]$/.test(text))throw new Fault('Escolha uma das alternativas.');
   const auto=q.options.length&&/^[ABC]$/.test(q.answer),correct=auto&&text===q.answer,now=Date.now(),elapsed=Math.max(0,s.duration*1000-(s.deadline-now)),points=correct?Math.max(200,1000-Math.floor(elapsed/(s.duration*1000)*700)):0;
   // A verificação da fase e do prazo ocorre novamente dentro do INSERT atômico.
   const result=await db.prepare("INSERT OR IGNORE INTO answers(room_id,player_id,round,question_id,text,created_at,correct,points) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=? AND json_extract(state,'$.round')=? AND json_extract(state,'$.phase')='active' AND json_extract(state,'$.deadline')>?)").bind(room.id,who.id,s.round,q.id,text,now,correct?1:0,points,room.id,s.round,now).run();
   const prior=await db.prepare('SELECT id FROM answers WHERE room_id=? AND player_id=? AND round=?').bind(room.id,who.id,s.round).first();
   if(!result.meta.changes&&!prior)throw new Fault('O tempo terminou. Aguarde a próxima pergunta.',409);
   await maybeReveal(db,room);
   return json({received:true});
  }
  if(parts[3]==='control'&&req.method==='POST'){
   if(who.role!=='host')throw new Fault('Só a apresentadora pode fazer isso.',403);
   const b=await body(req),s=room.state,q=getCurrent(room);if(!/^[a-zA-Z0-9-]{8,80}$/.test(b.actionId||''))throw new Fault('Identificador de ação inválido.');
   if(s.lastAction===b.actionId)return json(await snapshot(db,room,who,assets,env.PUBLIC_ORIGIN||url.origin));
   switch(b.action){
    case 'next':setQuestion(room,nextQuestion(room,assets,s.block));break;
    case 'home':{s.block='all';setQuestion(room,room.bank.find(q=>q.block!==5&&qReady(q,assets)));break}
    case 'block':{const block=String(b.block);if(!['all','1','2','3','4','5','6'].includes(block))throw new Fault('Bloco inválido.');s.block=block;const chosen=block==='5'?room.bank.find(q=>q.block===5&&qReady(q,assets)&&!s.used.includes(q.id)):nextQuestion(room,assets,block);setQuestion(room,chosen);break}
    case 'question':{const chosen=room.bank.find(x=>x.id===b.questionId&&qReady(x,assets));setQuestion(room,chosen);break}
    case 'pause':{if(!q||s.phase==='revealed'||s.phase==='finished')throw new Fault('Escolha uma pergunta antes de iniciar.');if(s.phase==='active'){s.remaining=Math.max(0,s.deadline-Date.now());s.deadline=0;s.phase='paused'}else{s.remaining=s.remaining>0?s.remaining:s.duration*1000;s.deadline=Date.now()+s.remaining;s.phase='active';if(!s.startedAt)s.startedAt=Date.now()}break}
    case 'reveal':if(!q)throw new Fault('Escolha uma pergunta.');s.remaining=Math.max(0,s.deadline?s.deadline-Date.now():s.remaining);s.phase='revealed';s.deadline=0;break;
    case 'finish':s.phase='finished';s.deadline=0;break;
    case 'resetPoints':await db.prepare('UPDATE answers SET points=0 WHERE room_id=?').bind(room.id).run();break;
    case 'grade':{
     if(!q||q.options.length||s.phase!=='revealed')throw new Fault('Revele uma pergunta aberta antes de validar as respostas.');
     const correct=b.correct===true;await db.prepare('UPDATE answers SET correct=?,points=? WHERE room_id=? AND round=? AND player_id=?').bind(correct?1:0,correct?1000:0,room.id,s.round,String(b.playerId||'')).run();break;
    }
    default:throw new Fault('Ação desconhecida.');
   }
   s.lastAction=b.actionId;const result=await db.prepare('UPDATE rooms SET state=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(s),room.id,room.version).run();if(!result.meta.changes)throw new Fault('O painel mudou em outra janela. Tente novamente.',409);room.version++;return json(await snapshot(db,room,who,assets,env.PUBLIC_ORIGIN||url.origin));
  }
  throw new Fault('Rota não encontrada.',404);
 }catch(e){if(e instanceof Fault)return json({error:e.message},e.status);return json({error:'Não foi possível concluir agora. Tente novamente.'},500)}
}}
