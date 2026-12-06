'use strict';
const KEY='amanda-game-v1',SCREEN=new URLSearchParams(location.search).has('telao');
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let db,assets={},urls={},available={},audio=null,stopHandle,lastQ=null,toastHandle,runtimeFailure=false,ytPlayer=null,ytPoll=null,ytRequest=0,ytApiPromise=null,externalMusicWindow=null;
const defaults=()=>({names:['Time da noiva','Time do noivo'],scores:[0,0],points:[],date:'2026-12-06',block:'all',history:[],position:-1,used:[],revealed:false,live:false,deadline:0,playing:false,clockSeconds:30,clockRemaining:30000,clockEndsAt:0,overrides:{},custom:[],shuffle:false,compact:false});
let state;try{state={...defaults(),...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{state=defaults()}
const all=()=>[...window.QUESTIONS,...state.custom].map(q=>({...q,...state.overrides[q.id]}));
const current=()=>all().find(q=>q.id===state.history[state.position]);
function dayDifference(date){return Math.round((Date.UTC(2026,11,12)-Date.parse(date+'T00:00:00Z'))/86400000)}
function answer(q){if(q.answer==='date')return dayDifference(state.date)+' dias';const i='ABC'.indexOf(q.answer);return i>=0&&q.answer.length===1&&q.options[i]?q.answer+' · '+q.options[i]:q.answer}
function paths(q){return q.images|| (q.audio?[q.audio]:[])}
function youtubeMode(q){return !!q?.youtube?.id&&!available[q.audio]}
function ready(q){return q.enabled!==false&&!!q.answer.trim()&&(!!q.youtube?.id||paths(q).every(p=>available[p]))}
function eligible(){return all().filter(q=>q.block!==5&&(state.block==='all'||q.block===+state.block)&&ready(q))}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch{toast('Não foi possível salvar. Verifique o espaço do navegador.')}render()}
function toast(t){$('toast').textContent=t;$('toast').style.display='block';clearTimeout(toastHandle);toastHandle=setTimeout(()=>$('toast').style.display='none',4500)}
function stop(){if(externalMusicWindow){try{externalMusicWindow.close()}catch{}externalMusicWindow=null}ytRequest++;clearInterval(ytPoll);if(ytPlayer){ytPlayer.destroy();ytPlayer=null}const panel=$('youtubePanel');if(panel){panel.hidden=true;$('youtubeMount').innerHTML=''}clearTimeout(stopHandle);if(audio){audio.pause();audio.currentTime=0;audio=null}state.playing=false}
function choose(id,append=true){runtimeFailure=false;stop();if(append){state.history=state.history.slice(0,state.position+1);state.history.push(id);state.position++}if(!state.used.includes(id))state.used.push(id);state.revealed=false;state.live=false;state.deadline=0;resetClock();save()}
function next(){if(state.position<state.history.length-1){state.position++;choose(state.history[state.position],false);return}let pool=eligible().filter(q=>!state.used.includes(q.id));if(!pool.length){toast('Bloco concluído! Escolha outro bloco ou um desempate.');return}choose(pool[state.shuffle?Math.floor(Math.random()*pool.length):0].id)}
function mediaURL(p){return urls[p]||p}
const labels={1:'Amanda & Pedro',2:'Pop, tecnologia e viagens',3:'Imagens, memes e moda',4:'Som na caixa',5:'Desempate',6:'Não preciso dizer mais nada...'};
function render(){
 document.body.classList.toggle('screen',SCREEN);document.body.classList.toggle('compact',state.compact);
 for(let i=0;i<2;i++){ $('name'+i).textContent=state.names[i];$('score'+i).textContent=state.scores[i];$('pointName'+i).textContent=state.names[i] }
 const q=current();if(lastQ!==q?.id){if(audio)stop();lastQ=q?.id}
 $('quickBlock').value=state.block;
 $('compact').textContent=state.compact?'Mostrar comandos':'Modo discreto';
 document.querySelector('[data-action="undo"]').disabled=!state.points.length;
 document.querySelector('[data-action="back"]').disabled=state.position<=0;
 if(!q){$('question').textContent='Quem vai levar a cereja do bolo?';$('kind').textContent='A despedida da Amanda';$('blockLabel').textContent='É dia de gincana';$('progress').textContent='Vamos começar';$('options').innerHTML='';$('media').innerHTML='';$('answer').innerHTML='';$('status').textContent='Clique em Próxima para começar';return}
 $('blockLabel').textContent=labels[q.block];$('progress').textContent='Pergunta '+String(state.position+1).padStart(2,'0');$('kind').textContent=q.block===6?'Qual é a lembrança?':q.audio?'Som na caixa':q.images?'Olho na tela':q.options.length?'Múltipla escolha':'Resposta aberta';$('question').textContent=q.text;
 $('options').innerHTML=q.options.map((o,i)=>`<div class="option ${state.revealed&&q.answer[0]==='ABC'[i]?'correct':''}"><span class="letter">${'ABC'[i]}</span><span>${esc(o)}</span></div>`).join('');
 $('answer').textContent=state.revealed?'✓ '+answer(q):'';
 if(q.images){$('media').innerHTML=`<div class="gallery ${q.presentation==='looks'?'looks':''} ${q.images.length===1?'single':''}">${q.images.map((p,i)=>`<figure><img src="${esc(mediaURL(p))}" alt="Imagem ${q.images.length>1?'ABC'[i]:'da pergunta'}">${q.images.length>1?`<figcaption>${'ABC'[i]}</figcaption>`:''}</figure>`).join('')}</div>`;for(const img of $('media').querySelectorAll('img'))img.onerror=()=>{runtimeFailure=true;updateTimer()}}
 else if(q.audio){$('media').innerHTML=SCREEN&&youtubeMode(q)?'<span class="audio-button audience-audio">'+(state.playing?'♫ Tocando trecho…':'♫ A apresentadora toca o trecho')+'</span>':`<div class="audio-actions"><button class="audio-button ${state.playing?'playing':''}" data-action="play">${state.playing?'♫ Tocando trecho…':'▶ Tocar trecho'}</button>${youtubeMode(q)?'<button class="youtube-direct host" data-action="externalPlay">↗ Play no YouTube</button>':''}</div>`}
 else $('media').innerHTML='';
 if(state.revealed&&q.credit){const c=document.createElement('p');c.className='hint';c.textContent=q.credit;$('answer').append(c)}
 updateTimer();
}
function updateTimer(){updateClock();const q=current();if(!q)return;if(runtimeFailure){$('status').textContent='Mídia indisponível. Pule a pergunta sem alterar o placar.';return;}const left=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));$('status').textContent=state.deadline?(left?'Pode roubar! '+left+'…':'Tempo esgotado!'):state.revealed?'Resposta revelada':state.clockEndsAt&&clockLeft()===0?'Tempo esgotado!':state.live?'Valendo! Quem bate primeiro?':'Aguardando a apresentadora';}
setInterval(updateTimer,150);
async function play(q=current(),preview=false){if(!q?.audio)return;if(youtubeMode(q)){if(SCREEN)return;return playYouTube(q,preview)}stop();audio=new Audio(mediaURL(q.audio));audio.currentTime=Number(q.start)||0;audio.onended=()=>{state.playing=false;if(!preview)save()};audio.onerror=()=>{runtimeFailure=true;state.playing=false;toast('O áudio falhou. Confira o arquivo ou pule a pergunta.');if(!preview)save()};try{await audio.play();if(!preview){state.playing=true;save()}stopHandle=setTimeout(()=>{stop();if(!preview)save()},Math.max(.1,Number(q.duration)||5)*1000)}catch{toast('Não foi possível tocar. Confira o arquivo e a saída de som.')}}
function openYouTubeWindow(url){if(ytPlayer)ytPlayer.pauseVideo();if(externalMusicWindow){try{externalMusicWindow.close()}catch{}}externalMusicWindow=window.open(url,'quizz-youtube','popup,width=680,height=560');if(!externalMusicWindow)toast('Permita abrir o vídeo no navegador.');else $('youtubeStatus').textContent='Vídeo aberto só para a apresentadora. Clique no Play do YouTube; o corte é manual. Próxima ou Parar fecha essa janela.'}
function playExternal(q){if(!q?.youtube||SCREEN)return;stop();const panel=$('youtubePanel');document.body.append(panel);panel.hidden=false;const url='https://www.youtube.com/watch?v='+encodeURIComponent(q.youtube.id)+'&t='+Math.floor(Number(q.start)||0)+'s';$('youtubeFallback').href=url;openYouTubeWindow(url)}
function loadYouTubeAPI(){
 if(window.YT?.Player)return Promise.resolve();
 if(ytApiPromise)return ytApiPromise;
 ytApiPromise=new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{ytApiPromise=null;reject(new Error('YouTube indisponível'))},12000);
  window.onYouTubeIframeAPIReady=()=>{clearTimeout(timeout);resolve()};
  let script=document.getElementById('youtubeApiScript');
  if(!script){script=document.createElement('script');script.id='youtubeApiScript';script.src='https://www.youtube.com/iframe_api';script.onerror=()=>{clearTimeout(timeout);ytApiPromise=null;script.remove();reject(new Error('Sem conexão com o YouTube'))};document.head.append(script)}
 });return ytApiPromise;
}
async function playYouTube(q,preview){
 stop();runtimeFailure=false;const request=ytRequest;
 const panel=$('youtubePanel');($('preparation').open?$('preparation'):document.body).append(panel);panel.hidden=false;$('youtubeStatus').textContent='Carregando YouTube…';
 const start=Math.max(0,Number(q.start)||0),duration=Math.max(.1,Number(q.duration)||5);
 const url='https://www.youtube.com/watch?v='+encodeURIComponent(q.youtube.id)+'&t='+Math.floor(start)+'s';
 $('youtubeFallback').href=url;
 try{
  await loadYouTubeAPI();if(request!==ytRequest)return;
  const mount=document.createElement('div');mount.id='youtubePlayer';$('youtubeMount').append(mount);
  ytPlayer=new window.YT.Player('youtubePlayer',{
   host:'https://www.youtube-nocookie.com',videoId:q.youtube.id,width:'100%',height:225,
   playerVars:{autoplay:1,controls:1,playsinline:1,start:Math.floor(start),end:Math.ceil(start+duration),origin:location.origin,rel:0},
   events:{
    onReady(event){if(request!==ytRequest)return;event.target.loadVideoById({videoId:q.youtube.id,startSeconds:start,endSeconds:start+duration});$('youtubeStatus').textContent='Se não iniciar, clique no Play do vídeo. Trecho: '+start+'–'+(start+duration)+' s.'},
    onStateChange(event){if(request!==ytRequest)return;const playing=event.data===1;state.playing=playing;if(!preview)save();
     clearInterval(ytPoll);
     if(playing){$('youtubeStatus').textContent='Tocando trecho. Use Parar para encerrar.';ytPoll=setInterval(()=>{if(request!==ytRequest||!ytPlayer)return;try{if(ytPlayer.getCurrentTime()>=start+duration){ytPlayer.pauseVideo();clearInterval(ytPoll)}}catch{}},100)}
    },
    onError(){if(request!==ytRequest)return;state.playing=false;if(!preview)save();$('youtubeStatus').textContent='O YouTube bloqueou a reprodução aqui. Abra o vídeo oficial abaixo ou pule a pergunta.'}
   }
  });
 }catch{if(request!==ytRequest)return;$('youtubeStatus').textContent='Não foi possível carregar. Confira a internet ou abra o vídeo oficial abaixo.'}
}
async function openDB(){return new Promise(resolve=>{try{const r=indexedDB.open('amanda-media',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>{db=r.result;const t=db.transaction('files'),s=t.objectStore('files'),keys=s.getAllKeys(),vals=s.getAll();t.oncomplete=()=>{keys.result.forEach((k,i)=>{assets[k]=vals.result[i];urls[k]=URL.createObjectURL(vals.result[i])});resolve()}};r.onerror=()=>{toast('Arquivos importados não podem ser salvos neste navegador.');resolve()}}catch{resolve()}})}
async function probe(p){if(urls[p])return true;return new Promise(resolve=>{if(/\.(mp3|wav|ogg|m4a)$/i.test(p)){const a=new Audio();a.onloadedmetadata=()=>resolve(true);a.onerror=()=>resolve(false);a.src=p;setTimeout(()=>resolve(false),3000)}else{const img=new Image();img.onload=()=>resolve(true);img.onerror=()=>resolve(false);img.src=p}})}
async function scan(){const ps=[...new Set(all().flatMap(paths))];await Promise.all(ps.map(async p=>available[p]=await probe(p)))}
async function importFile(path,file){if(!db)return toast('Armazenamento indisponível. Copie o arquivo para a pasta media.');if(!file||!file.type.match(/^(image|audio)\//))return toast('Escolha um arquivo de imagem ou áudio.');const url=URL.createObjectURL(file);const valid=await new Promise(resolve=>{const m=file.type.startsWith('image')?new Image():new Audio();m.onload=()=>resolve(true);m.onloadedmetadata=()=>resolve(true);m.onerror=()=>resolve(false);m.src=url;setTimeout(()=>resolve(false),4000)});URL.revokeObjectURL(url);if(!valid)return toast('Este navegador não conseguiu abrir o arquivo.');const tx=db.transaction('files','readwrite');tx.objectStore('files').put(file,path);tx.oncomplete=()=>{if(urls[path])URL.revokeObjectURL(urls[path]);urls[path]=URL.createObjectURL(file);available[path]=true;assets[path]=file;localStorage.setItem('amanda-media-revision',String(Date.now()));renderPrep();render();toast('Arquivo salvo. Teste a prévia e confira se não entrega a resposta.')};tx.onerror=()=>toast('Sem espaço para salvar o arquivo. Use a pasta media.')}
function resetClock(){state.clockRemaining=(Number(state.clockSeconds)||30)*1000;state.clockEndsAt=0}
function clockLeft(){return state.clockEndsAt?Math.max(0,state.clockEndsAt-Date.now()):Math.max(0,state.clockRemaining??30000)}
function toggleClock(){if(!current())return;const remaining=clockLeft();if(state.clockEndsAt&&remaining>0){state.clockRemaining=remaining;state.clockEndsAt=0}else{state.clockRemaining=remaining>0?remaining:(state.clockSeconds||30)*1000;state.clockEndsAt=Date.now()+state.clockRemaining;state.live=true}save()}
function updateClock(){const el=$('clockTime');if(!el)return;const left=clockLeft(),seconds=Math.ceil(left/1000),running=!!state.clockEndsAt&&left>0;el.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');$('clockIcon').textContent=running?'Ⅱ':'▶';$('questionTimer').setAttribute('aria-label',(running?'Pausar':'Iniciar')+' cronômetro');$('questionTimer').classList.toggle('expired',left===0);}
function goToQuestion(id){const q=all().find(q=>q.id===id);if(!q||!ready(q))return toast('Essa pergunta está desativada ou ainda está pendente.');const i=state.history.indexOf(id);if(i>=0){state.position=i;choose(id,false)}else choose(id)}
function navigateBlock(block){state.block=block;const pool=all().filter(q=>(block==='all'?q.block!==5:q.block===Number(block))&&ready(q));const q=pool.find(q=>!state.used.includes(q.id))||pool[0];if(q)goToQuestion(q.id);else{save();toast('Este bloco ainda não tem perguntas prontas.')}}
function renderManager(){const term=$('questionSearch').value.trim().toLocaleLowerCase('pt-BR'),block=$('managerBlock').value;const list=all().filter(q=>(block==='all'||q.block===Number(block))&&(!term||(q.id+' '+q.text).toLocaleLowerCase('pt-BR').includes(term)));$('managerList').innerHTML=list.length?list.map(q=>`<details class="prep-row"><summary><span>${esc(q.id.toUpperCase())} · ${esc(q.text)}</span><span class="badge ${ready(q)?'':'pending'}">${q.enabled===false?'Desativada':ready(q)?'✓ Pronta':'Pendente'}</span></summary><div class="edit"><label class="check-label"><input type="checkbox" data-enabled="${q.id}" ${q.enabled!==false?'checked':''}> Usar na partida</label><label>Pergunta<textarea rows="3" data-edit-text="${q.id}">${esc(q.text)}</textarea></label>${q.options.map((o,i)=>`<label>Alternativa ${'ABC'[i]}<input value="${esc(o)}" data-option="${q.id}" data-index="${i}"></label>`).join('')}<label>Gabarito ${q.options.length?'(A, B ou C)':''}<input data-answer="${q.id}" value="${esc(q.answer==='date'?answer(q):q.answer)}" ${q.answer==='date'?'disabled':''}></label>${q.answer==='date'?'<p class="hint">Calculado pela data da brincadeira, configurada em Preparar.</p>':''}<button data-goto="${q.id}" ${ready(q)?'':'disabled'}>Abrir no jogo</button></div></details>`).join(''):'<p>Nenhuma pergunta encontrada.</p>';}
function setOverride(id,patch){state.overrides[id]={...state.overrides[id],...patch};save()}
function renderPrep(){
 for(let i=0;i<2;i++)$('team'+i).value=state.names[i];$('date').value=state.date;$('block').value=state.block;$('clockDuration').value=String(state.clockSeconds);
 const list=all();$('prepSummary').textContent=list.filter(q=>ready(q)&&!youtubeMode(q)).length+' locais · '+list.filter(q=>ready(q)&&youtubeMode(q)).length+' YouTube · '+list.filter(q=>!q.answer).length+' sem resposta · '+list.filter(q=>!q.youtube?.id&&paths(q).some(p=>!available[p])).length+' sem mídia';
 $('questionList').innerHTML=list.map(q=>`<details class="prep-row"><summary><span>${esc(q.id.toUpperCase())} · ${esc(q.text)}</span><span class="badge ${ready(q)?'':'pending'}">${ready(q)?'✓ Pronta':!q.answer?'Preencher resposta':'Adicionar mídia'}</span></summary><div class="edit"><label>Gabarito ${q.options.length?'(A, B ou C)':''}<input data-answer="${q.id}" value="${esc(q.answer==='date'?answer(q):q.answer)}" ${q.answer==='date'?'disabled':''}></label>${q.options.length?'<p class="hint">'+q.options.map((o,i)=>'ABC'[i]+') '+esc(o)).join(' · ')+'</p>':''}${q.needs?'<p class="hint">'+esc(q.needs)+'</p>':''}${q.youtube?'<p class="hint">Modo: '+(youtubeMode(q)?'YouTube online':'arquivo local')+' · <a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v='+esc(q.youtube.id)+'">Abrir vídeo oficial</a></p>':''}${paths(q).map((p,i)=>`<label>${q.images?'Imagem '+(q.images.length>1?'ABC'[i]:''):'Áudio'} · ${esc(p)}<input type="file" accept="${q.audio?'audio/*':'image/*'}" data-file="${esc(p)}"></label>`).join('')}${q.audio?`<div class="trim"><label>Início (s)<input type="number" min="0" step="0.1" data-start="${q.id}" value="${q.start||0}"></label><label>Duração (s)<input type="number" min="0.1" max="30" step="0.1" data-duration="${q.id}" value="${q.duration||5}"></label></div>`:''}${paths(q).length?`<button data-preview="${q.id}" ${ready(q)||paths(q).every(p=>available[p])?'':'disabled'}>Testar mídia</button><div class="preview" id="preview-${q.id}"></div>`:''}<p class="hint">${esc(q.credit||'Gabarito fornecido pela organizadora.')}</p></div></details>`).join('');
}
const actions={
 home(){state.block='all';const q=all().find(q=>q.block!==5&&ready(q));if(q)goToQuestion(q.id)},
 clockToggle(){toggleClock()},clockReset(){resetClock();save()},
 manage(){renderManager();$('manager').showModal()},closeManager(){$('manager').close()},
 next,skip:next,back(){if(state.position>0){state.position--;choose(state.history[state.position],false)}},
 reveal(){if(current()){state.revealed=true;state.deadline=0;save()}},go(){if(current()){state.live=true;state.deadline=0;save()}},timer(){if(current()){state.live=true;state.deadline=Date.now()+3000;save()}},
 externalPlay(){playExternal(current())},
 point0(){point(0)},point1(){point(1)},undo(){const i=state.points.pop();if(i!==undefined){state.scores[i]--;save()}},play(){play()},
 prepare(){renderPrep();$('preparation').showModal()},close(){stop();save();$('preparation').close()},
 apply(){if(!$('date').value)return toast('Escolha a data da brincadeira.');state.names=[$('team0').value.trim()||'Lado 1',$('team1').value.trim()||'Lado 2'];state.date=$('date').value;const seconds=Number($('clockDuration').value)||30;if(seconds!==state.clockSeconds){state.clockSeconds=seconds;resetClock()}const change=state.block!==$('block').value;state.block=$('block').value;if(change){stop();state.history=state.history.slice(0,state.position+1);state.revealed=false}save();toast('Configuração salva. A próxima pergunta seguirá o bloco escolhido.')},
 shuffle(){actions.apply();state.shuffle=true;save();$('preparation').close();next()},
 tie(){const id=state.used.includes('b5')||state.used.includes('t1')?'t2':'t1';if(state.used.includes(id))return toast('Os dois desempates já foram usados.');$('preparation').close();choose(id)},
 resetPoints(){if(confirm('Resetar os pontos dos dois lados? A pergunta atual e as perguntas usadas serão mantidas.')){state.scores=[0,0];state.points=[];save();toast('Pontos zerados.')}},
 reset(){if(confirm('Zerar placar e perguntas usadas? A configuração e as mídias serão mantidas.')){stop();state={...defaults(),names:state.names,date:state.date,overrides:state.overrides,custom:state.custom,compact:state.compact};save();renderPrep()}},
 compact(){state.compact=!state.compact;save()},
 screen(){const w=window.open('equipes.html?telao=1','amanda-telao');if(!w)toast('Permita a janela do telão no navegador.')},
 fullscreen(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>toast('Use a opção Tela cheia do navegador.'))},
 add(){const text=$('newText').value.trim(),a=$('newAnswer').value.trim();if(!text)return toast('Escreva a pergunta.');state.custom.push({id:'p'+Date.now(),block:Number($('newBlock').value)||1,text,answer:a,options:[]});save();renderManager();$('newText').value='';$('newAnswer').value=''},
 stopMedia(){stop();save()},
 soundtest(){play(all().find(q=>q.id==='d7'),true)}
};
function point(i){if(!current())return;state.scores[i]++;state.points.push(i);save();const el=$('score'+i);el.classList.remove('score-pop');void el.offsetWidth;el.classList.add('score-pop')}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.action){if(SCREEN&& !['fullscreen','play','clockToggle'].includes(b.dataset.action))return;actions[b.dataset.action]?.()}if(b.dataset.goto){$('manager').close();const q=all().find(q=>q.id===b.dataset.goto);if(q)state.block=String(q.block);goToQuestion(b.dataset.goto)}if(b.dataset.preview){const q=all().find(q=>q.id===b.dataset.preview);if(q.audio)play(q,true);else $('preview-'+q.id).innerHTML=q.images.map(p=>`<img src="${esc(mediaURL(p))}" alt="Prévia da mídia">`).join('')}});
document.addEventListener('change',async e=>{const el=e.target;if(el.dataset.file)await importFile(el.dataset.file,el.files[0]);for(const k of ['answer','start','duration'])if(el.dataset[k]){const id=el.dataset[k];let val=k==='answer'?el.value.trim():Math.max(k==='duration'?.1:0,Number(el.value)||0);const q=all().find(q=>q.id===id);if(k==='answer'&&q.options.length&& !/^[ABC]$/.test(val)&&val!==''){toast('Use A, B ou C para o gabarito.');return}state.overrides[id]={...state.overrides[id],[k]:val};save();const row=el.closest('details'),badge=row.querySelector('.badge'),isReady=ready(all().find(q=>q.id===id));badge.textContent=isReady?'✓ Pronta':'Pendente';const go=row.querySelector('[data-goto]');if(go)go.disabled=!isReady;} });
document.addEventListener('click',e=>{const a=e.target.closest('#youtubeFallback');if(a&&!SCREEN){e.preventDefault();openYouTubeWindow(a.href)}});
document.addEventListener('input',e=>{if(e.target.id==='questionSearch')renderManager()});
document.addEventListener('change',e=>{const el=e.target;
 if(el.id==='quickBlock')navigateBlock(el.value);
 if(el.id==='managerBlock')renderManager();
 if(el.dataset.editText){const text=el.value.trim();if(!text)return toast('A pergunta não pode ficar vazia.');setOverride(el.dataset.editText,{text})}
 if(el.dataset.option){const q=all().find(q=>q.id===el.dataset.option),options=[...q.options];if(!el.value.trim())return toast('A alternativa não pode ficar vazia.');options[Number(el.dataset.index)]=el.value.trim();setOverride(q.id,{options})}
 if(el.dataset.enabled){setOverride(el.dataset.enabled,{enabled:el.checked});renderManager()}
});
document.addEventListener('keydown',e=>{if(e.target.closest('input,textarea,select,[contenteditable="true"]')||$('preparation').open||$('manager').open)return;const m={ArrowRight:'next',ArrowLeft:'back',Enter:'reveal',' ':'go','1':'point0','2':'point1',u:'undo',t:'timer',p:'play',f:'fullscreen'};if(SCREEN&&e.key!=='f'&&e.key!=='p')return;const a=m[e.key];if(a){e.preventDefault();actions[a]()}});
window.addEventListener('storage',async e=>{if(e.key===KEY&&e.newValue){try{state={...defaults(),...JSON.parse(e.newValue)};render()}catch{}}if(e.key==='amanda-media-revision'){await openDB();await scan();render()}});
$('preparation').addEventListener('cancel',()=>{stop();save()});
(async()=>{await openDB();await scan();render();if(!SCREEN&&!current()&&eligible().length)next()})();
