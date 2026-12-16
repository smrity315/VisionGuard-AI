/* MENTORA · app.js — Complete frontend application */
const $=s=>document.querySelector(s);const $$=s=>document.querySelectorAll(s);
let user=null,token='',state={sessions:[],syllabi:[],library:[],folders:[],extractedDocuments:[]},active=null,monitor={camera:null,mic:null,seconds:0,timer:null,paused:false};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500)};
const escapeHtml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const timeGreeting=()=>{const h=new Date().getHours();return h<5?'Good night':h<12?'Good morning':h<17?'Good afternoon':h<21?'Good evening':'Good night'};
const fmtDate=d=>new Date(d).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const fmtTime=d=>new Date(d).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
async function api(path,method='GET',body){const r=await fetch(path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Request failed');return d}
async function load(){try{state=await api('/api/state');user=state.user||{name:'Local learner',email:'local@mentora.invalid'};active=state.sessions?.find(s=>!s.endedAt)||null}catch(e){toast(e.message)}profile();render('dashboard')}
function profile(){$('#profileName').textContent=user?.name||'Local learner';$('#profileEmail').textContent='Local development mode';$('#avatar').textContent=(user?.name||'L')[0].toUpperCase()}
const titles={dashboard:[()=>timeGreeting()+', '+(user?.name||'learner')+'.','Your learning space is ready when you are.'],learning:['My Learning','Turn your syllabus into a clear path forward.'],tutor:['AI Tutor','Ask questions and learn in the way that works for you.'],animations:['Animation Studio','See difficult ideas move, step by step.'],focus:['Focus Monitor','A gentle, privacy-first study companion.'],journey:['My Study Journey','Your progress, preserved day by day.'],library:['My Library','Keep your learning resources close and organized.'],analytics:['Analytics','See patterns, celebrate progress, and adjust your plan.'],settings:['Settings','Shape MENTORA around your learning preferences.']};
function render(view){$$('.nav').forEach(b=>b.classList.toggle('active',b.dataset.view===view));const t=titles[view];$('#pageTitle').textContent=typeof t[0]==='function'?t[0]():t[0];$('#pageSubtitle').textContent=t[1];$('#view').innerHTML={dashboard,learning,tutor,animations,focus,journey,library,analytics,settings}[view]();bind(view)}

/* ── Dashboard ── */
function dashboard(){
  const completed=state.sessions?.filter(s=>s.endedAt)||[];
  const totalMin=completed.reduce((a,s)=>a+(s.durationMinutes||0),0);
  const todayStr=new Date().toISOString().slice(0,10);
  const todayMin=completed.filter(s=>s.startedAt?.startsWith(todayStr)).reduce((a,s)=>a+(s.durationMinutes||0),0);
  const subjects=[...new Set(state.syllabi?.map(s=>s.title)||[])];
  const recentSessions=completed.slice(-3).reverse();
  return `<div class="grid">
  <div class="card hero"><p class="eyebrow" style="color:#dcd8ff">TODAY'S MOMENT</p><h2>Small steps become extraordinary journeys.</h2><p>Choose a topic, start a focus session, and let your future self thank you.</p><button class="secondary" data-go="tutor">Ask the tutor →</button></div>
  <div class="card stat"><span class="label">TODAY</span><h3>${todayMin}<small> min</small></h3><span class="pill">Local records</span></div>
  <div class="card stat"><span class="label">TOTAL STUDY</span><h3>${totalMin}<small> min</small></h3><span class="pill">${completed.length} sessions</span></div>
  <div class="card stat"><span class="label">SUBJECTS</span><h3>${subjects.length}</h3><span class="pill">${state.syllabi?.length||0} paths</span></div>
  <div class="section-title"><h2>Continue learning</h2><button class="secondary" data-go="learning">View all</button></div>
  <div class="card view-card">${recentSessions.length?recentSessions.map(s=>`<div class="item"><div><b>${escapeHtml(s.subject)}</b><div class="label">${fmtDate(s.startedAt)} · ${s.durationMinutes||0} min</div></div><span class="pill">Completed</span></div>`).join(''):'<div class="item"><div><b>Build your first learning path</b><div class="label">Upload a syllabus or add topics manually</div></div><span class="pill">Start here</span></div>'}<div class="item"><div><b>Practice with your AI tutor</b><div class="label">Beginner, exam, Hindi or Hinglish explanations</div></div><button class="secondary" data-go="tutor">Open</button></div></div>
  <div class="card side-card"><span class="label">FOCUS SESSION</span><h2>${active?'In progress':'Ready when you are'}</h2><p class="muted">${active?escapeHtml(active.subject):'Start a distraction-free session.'}</p><button class="primary" data-go="focus">${active?'View monitor':'Start session'}</button></div>
  </div>`}

/* ── Learning ── */
function learning(){
  return `<div class="grid"><div class="card view-card"><h2>Learning paths</h2><p class="muted">Add topics from your syllabus. Source content stays separate from recommendations.</p>
  <form class="form" id="syllabusForm"><input name="title" placeholder="Course or syllabus name" required><textarea name="topics" placeholder="Topics separated by commas" required></textarea><button class="primary">Add learning path</button></form>
  ${state.syllabi?.length?state.syllabi.map(s=>`<div class="item"><div><b>${escapeHtml(s.title)}</b><div class="label">${s.topics.slice(0,5).map(t=>escapeHtml(t)).join(' · ')}${s.topics.length>5?' …':''}</div></div><span class="pill">${s.topics.length} topics</span></div>`).join(''):'<div class="empty">No learning paths yet.</div>'}
  </div><div class="card side-card"><span class="label">YOUR NEXT STEP</span><h2>Pick one topic.</h2><p class="muted">A focused 25-minute session is enough to build momentum.</p><button class="primary" data-go="focus">Start focus →</button></div></div>`}

/* ── AI Tutor ── */
function tutor(){
  return `<div class="grid"><div class="card view-card"><h2>Contextual AI Tutor</h2><p class="muted">Ask for a beginner, exam, Hindi, or Hinglish explanation. Answers are grounded in your uploaded documents.</p>
  <div id="tutorStatus" class="badge info">Checking AI status…</div>
  <form class="form" id="tutorForm"><input name="topic" placeholder="What do you want to understand?" required><select name="style"><option>Simple explanation</option><option>Explain like I am 10</option><option>Exam-oriented notes</option><option>Hinglish explanation</option><option>Hindi explanation</option></select><button class="primary">Explain this topic</button></form>
  <div id="tutorHistory"></div>
  <div id="answer"></div></div>
  <div class="card side-card"><span class="label">GOOD PROMPTS</span><div class="item"><b>Teach me from basics</b></div><div class="item"><b>Give me a real-world analogy</b></div><div class="item"><b>Quiz me with five questions</b></div>
  ${state.syllabi?.length?'<div style="margin-top:16px"><span class="label">FROM YOUR SYLLABI</span>'+state.syllabi.flatMap(s=>s.topics.slice(0,3)).slice(0,5).map(t=>`<div class="item" style="cursor:pointer" data-suggest="${escapeHtml(t)}"><b>${escapeHtml(t)}</b></div>`).join('')+'</div>':''}
  </div></div>`}

/* ── Animations ── */
function animations(){
  return `<div class="grid"><div class="card view-card"><div class="section-title"><h2>Interactive visual lab</h2><select id="animationSelect"><option value="binary">Loading simulations…</option></select></div>
  <form class="animation-prompt" id="animationPromptForm"><label for="animationPrompt"><b>Ask a question and see it move</b><span class="muted">Describe a concept like "How does binary search work?"</span></label><div class="animation-prompt-row"><input id="animationPrompt" name="prompt" placeholder="What do you want to visualize?" required><button class="primary" type="submit">Create animation</button></div><p class="label" id="animationPromptStatus" aria-live="polite"></p></form>
  <canvas id="animationCanvas" width="760" height="300"></canvas>
  <div class="animation-controls"><button class="secondary" id="animationPlay">▶ Play</button><button class="secondary" id="animationStep">Step forward</button><button class="secondary" id="animationReset">Restart</button><label>Speed <input id="animationSpeed" type="range" min="1" max="10" value="5"></label></div>
  <p class="muted" id="animationCaption">Choose one of the ten simulations and step through it.</p></div>
  <div class="card side-card"><span class="label">ANIMATION STUDIO</span><h2>Understand by seeing.</h2><p class="muted">All ten deterministic simulation engines are available locally with explanations, zoom, speed, and step controls.</p></div></div>`}

/* ── Focus ── */
function focus(){
  const subjects=[...new Set((state.syllabi||[]).map(s=>s.title))];
  const subjectOptions=subjects.length?subjects.map(s=>`<option>${escapeHtml(s)}</option>`).join(''):'';
  return `<div class="grid"><div class="card hero"><p class="eyebrow" style="color:#dcd8ff">FOCUS MONITOR</p><h2>${active?'Your session is active.':'Make space for deep work.'}</h2><p>Monitoring is opt-in. Signals are estimates. Raw camera and audio are not recorded.</p>
  ${active?`<button class="secondary" id="sessionBtn">End study session</button>`:`<div class="form" style="display:flex;gap:8px;margin-top:14px"><select id="sessionSubject" style="flex:1;padding:11px;border-radius:10px;border:1px solid rgba(255,255,255,0.3);background:rgba(255,255,255,0.15);color:#fff"><option>General Study</option>${subjectOptions}</select><button class="secondary" id="sessionBtn">Start study session</button></div>`}
  </div>
  <div class="card stat"><span class="label">SESSION TIMER</span><h3 id="sessionTimer">${fmt(monitor.seconds)}</h3><span class="pill">${active?'Session active':'Ready'}</span></div>
  <div class="card view-card"><h2>Privacy-first monitor</h2><div class="monitor-grid"><div style="position:relative"><video id="cameraPreview" autoplay muted playsinline></video><div class="cv-overlay" id="cvOverlay"></div><div class="signal-row"><span id="cameraSignal" class="signal off">Camera off</span><span id="micSignal" class="signal off">Mic off</span></div></div>
  <div class="monitor-actions"><button class="secondary" id="cameraBtn">Enable camera</button><button class="secondary" id="micBtn">Enable microphone</button><button class="secondary" id="pauseMonitor">${monitor.paused?'Resume signals':'Pause signals'}</button><label class="toggle-line"><input type="checkbox" checked> Gentle warnings</label><div id="liveWarning" class="monitor-warning" role="alert" hidden></div>
  <div class="signal-card"><b>Estimated signals</b><p id="signalText">No monitoring signal collected. Enable a device explicitly to begin.</p><p id="cvAnalysis" class="cv-analysis">Nothing detected yet.</p></div></div></div></div>
  <div class="card side-card"><span class="label">ACTIVE POLICY</span><h2>Transparent & local.</h2><p class="muted">Camera and microphone permissions are controlled by you.</p><button class="secondary" id="clearMonitor">Clear monitor state</button></div></div>`}

/* ── Journey ── */
function fmt(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function journey(){
  const sessions=(state.sessions||[]).slice().reverse();
  const subjects=[...new Set(sessions.map(s=>s.subject))];
  return `<div class="grid"><div class="card view-card"><h2>Session timeline</h2>
  ${subjects.length>1?`<div style="margin-bottom:12px"><select id="journeyFilter"><option value="">All subjects</option>${subjects.map(s=>`<option>${escapeHtml(s)}</option>`).join('')}</select></div>`:''}
  <div id="journeyList">${renderJourneySessions(sessions)}</div></div>
  <div class="card side-card"><span class="label">HISTORY</span><h2>Keep showing up.</h2><p class="muted">Records survive app restarts. ${sessions.length} sessions recorded.</p></div></div>`}
function renderJourneySessions(sessions){
  return sessions.length?sessions.map(s=>{
    const dur=s.durationMinutes||0;const maxDur=Math.max(...(state.sessions||[]).map(x=>x.durationMinutes||1),1);
    return `<div class="item"><div style="flex:1"><b>${escapeHtml(s.subject)}</b><div class="label">${fmtDate(s.startedAt)} ${fmtTime(s.startedAt)}${s.endedAt?' · '+dur+' min':''}</div>${s.endedAt?`<div class="progress" style="margin-top:6px;max-width:200px"><i style="width:${Math.min(100,dur/maxDur*100)}%"></i></div>`:''}</div><span class="pill">${s.endedAt?dur+' min':'Active'}</span></div>`
  }).join(''):'<div class="empty">Your completed sessions will appear here.</div>'}

/* ── Library ── */
function library(){
  const files=(state.library||[]);
  const folders=(state.folders||[]);
  return `<div class="grid"><div class="card view-card"><h2>My Library</h2><p class="muted">Save notes and document references privately.</p>
  <div id="libraryQuota"></div>
  <div class="folder-tree" id="folderTree">${renderFolders(folders,files)}</div>
  <form class="form" id="libraryForm"><input name="name" placeholder="Note or document name" required><input name="size" type="number" placeholder="Size in KB"><select name="folderId" id="libraryFolderSelect"><option value="">Root</option>${folders.map(f=>`<option value="${f.id}">${escapeHtml(f.name)}</option>`).join('')}</select><button class="primary">Save to library</button></form>
  <div style="margin-top:12px"><button class="secondary" id="createFolderBtn">+ New folder</button></div>
  <div id="libraryFiles">${renderLibraryFiles(files)}</div></div>
  <div class="card side-card"><span class="label">STORAGE</span><h2>Local-first.</h2><p class="muted">Your records stay in this project's data folder.</p>
  <div id="storageInfo"></div></div></div>`}
function renderFolders(folders,files){
  if(!folders?.length)return '';
  const root=folders.filter(f=>!f.parentId);
  return root.map(f=>renderFolderItem(f,folders,files,0)).join('');
}
function renderFolderItem(folder,allFolders,files,depth){
  const children=allFolders.filter(f=>f.parentId===folder.id);
  const fileCount=files.filter(f=>f.folderId===folder.id).length;
  return `<div class="folder-item" style="padding-left:${12+depth*20}px" data-folder-id="${folder.id}"><span class="folder-icon">📁</span><b>${escapeHtml(folder.name)}</b><span class="label" style="margin-left:4px">${fileCount}</span><div class="folder-actions"><button class="secondary" data-rename-folder="${folder.id}" title="Rename">✏</button><button class="secondary" data-delete-folder="${folder.id}" title="Delete">✕</button></div></div>${children.map(c=>renderFolderItem(c,allFolders,files,depth+1)).join('')}`;
}
function renderLibraryFiles(files){
  return files.length?files.map(f=>`<div class="item"><div><b>${escapeHtml(f.name)}</b><div class="label">${fmtDate(f.addedAt)}${f.subject?' · '+escapeHtml(f.subject):''}${f.mimeType?' · '+escapeHtml(f.mimeType):''}</div></div><div style="display:flex;gap:4px"><button class="secondary" data-rename-file="${f.id}" title="Rename" style="padding:6px 10px;font-size:11px">✏</button><button class="secondary" data-delete-file="${f.id}" title="Delete" style="padding:6px 10px;font-size:11px">✕</button></div></div>`).join(''):'<div class="empty">Your private library is empty.</div>'}

/* ── Analytics ── */
function analytics(){
  const completed=(state.sessions||[]).filter(s=>s.endedAt);
  const totalMin=completed.reduce((a,s)=>a+(s.durationMinutes||0),0);
  const subjects={};completed.forEach(s=>{subjects[s.subject]=(subjects[s.subject]||0)+(s.durationMinutes||0)});
  const daily={};completed.forEach(s=>{const d=s.startedAt?.slice(0,10);if(d)daily[d]=(daily[d]||0)+(s.durationMinutes||0)});
  const activeDays=Object.keys(daily).sort();
  let streak=0;const today=new Date().toISOString().slice(0,10);
  for(let i=activeDays.length-1;i>=0;i--){const diff=i===activeDays.length-1?0:(Date.parse(activeDays[i+1])-Date.parse(activeDays[i]))/86400000;if(diff<=1)streak++;else break}
  return `<div class="grid">
  <div class="card stat"><span class="label">TOTAL LOGGED</span><h3>${totalMin}<small> min</small></h3><span class="pill">From real sessions</span></div>
  <div class="card stat"><span class="label">SESSIONS</span><h3>${completed.length}</h3><span class="pill">Keep building</span></div>
  <div class="card stat"><span class="label">DISTRACTED TIME</span><h3 id="distractionMinutes">—<small> min</small></h3><span class="pill" id="distractionNote">Loading events</span></div>
  <div class="card view-card"><h2>Distraction breakdown</h2><div id="distractionBreakdown" class="muted">Loading detected events...</div></div>
  <div class="card stat"><span class="label">STREAK</span><h3>${streak}<small> days</small></h3><span class="pill">${streak>0?'🔥 On fire':'Start today'}</span></div>
  <div class="card view-card"><h2>Subject breakdown</h2>${Object.keys(subjects).length?Object.entries(subjects).sort((a,b)=>b[1]-a[1]).map(([subj,mins])=>`<div class="item"><div><b>${escapeHtml(subj)}</b><div class="progress" style="margin-top:4px;max-width:300px"><i style="width:${Math.min(100,mins/Math.max(totalMin,1)*100)}%"></i></div></div><span class="pill">${mins} min</span></div>`).join(''):'<div class="empty">Complete sessions to see subject analytics.</div>'}</div>
  <div class="card view-card"><h2>Daily activity</h2><div class="chart-container"><canvas id="dailyChart" height="200"></canvas></div></div>
  <div class="card side-card"><h2>Study calendar</h2><div id="studyCalendar"></div></div>
  <div class="card view-card"><h2>Your trend</h2><p class="muted">Analytics are derived from stored session records.</p><div class="progress"><i style="width:${Math.min(100,totalMin/3)}%"></i></div></div>
  </div>`}

/* ── Settings ── */
function settings(){
  return `<div class="grid"><div class="card view-card"><h2>Preferences</h2>
  <div class="item"><div><b>Theme mode</b><div class="label">Use the sun button to switch modes</div></div><button class="secondary" id="themeSetting">Toggle</button></div>
  <div class="item"><div><b>Data mode</b><div class="label">Local-first storage enabled</div></div><span class="pill">Local</span></div>
  <div class="item"><div><b>Privacy</b><div class="label">Camera and microphone are off until enabled</div></div><span class="pill">Protected</span></div>
  <div class="item"><div><b>AI Provider</b><div class="label" id="settingsOllamaStatus">Checking…</div></div><span class="badge info" id="settingsOllamaBadge">…</span></div>
  <div class="item"><div><b>Backup data</b><div class="label">Export all your data as JSON</div></div><button class="secondary" id="backupBtn">Download backup</button></div>
  <div class="item"><div><b>Restore data</b><div class="label">Import a previous backup</div></div><input type="file" id="restoreFile" accept=".json" style="font-size:12px"></div>
  </div>
  <div class="card side-card"><span class="label">ENVIRONMENT</span><h2>Adaptive themes</h2><p class="muted">MENTORA adapts its theme based on time of day, season, and weather.</p><div id="environmentInfo"></div><div id="festivalCalendar" class="festival-list"></div></div>
  </div>`}

/* ── Bindings ── */
async function bind(view){
  $$('[data-go]').forEach(b=>b.onclick=()=>render(b.dataset.go));
  /* Syllabus form */
  $('#syllabusForm')?.addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/syllabus','POST',Object.fromEntries(new FormData(e.target)));state=await api('/api/state');toast('Learning path added');render('learning')}catch(x){toast(x.message)}});
  /* Library form */
  $('#libraryForm')?.addEventListener('submit',async e=>{e.preventDefault();const fd=Object.fromEntries(new FormData(e.target));if(fd.folderId==='')delete fd.folderId;try{await api('/api/library','POST',fd);state=await api('/api/state');toast('Saved to your library');render('library')}catch(x){toast(x.message)}});
  /* Tutor form */
  $('#tutorForm')?.addEventListener('submit',async e=>{e.preventDefault();try{const d=await api('/api/tutor','POST',Object.fromEntries(new FormData(e.target)));const citations=(d.citations||[]).map(c=>`<li>${escapeHtml(c.originalFilename)}${c.pageNumber?` · page ${c.pageNumber}`:''}${c.slideNumber?` · slide ${c.slideNumber}`:''} · ${escapeHtml(c.sourceText.slice(0,180))}</li>`).join('');$('#answer').innerHTML=`<div class="card answer"><b>MENTORA SAYS</b><p>${escapeHtml(d.answer)}</p><span class="label">Provider: ${escapeHtml(d.provider||'unknown')}</span>${citations?`<p class="label">Sources</p><ul>${citations}</ul>`:''}</div>`}catch(x){toast(x.message)}});
  /* Topic suggestions */
  $$('[data-suggest]').forEach(el=>el.onclick=()=>{const input=$('#tutorForm input[name=topic]');if(input){input.value=el.dataset.suggest;input.focus()}});
  /* Session button */
  $('#sessionBtn')?.addEventListener('click',async()=>{try{if(active){await api('/api/sessions/stop','POST',{id:active.id});active=null;monitor.seconds=0;toast('Session saved')}else{const subject=$('#sessionSubject')?.value||'General Study';active=await api('/api/sessions/start','POST',{subject});toast('Focus session started')}state=await api('/api/state');render('focus');timer()}catch(x){toast(x.message)}});
  /* Focus bindings */
  if(view==='focus')focusBind();
  /* Animation bindings */
  if(view==='animations')animationBind();
  /* Theme toggle */
  $('#themeSetting')?.addEventListener('click',theme);
  /* Journey filter */
  $('#journeyFilter')?.addEventListener('change',e=>{const filter=e.target.value;const filtered=filter?(state.sessions||[]).filter(s=>s.subject===filter).reverse():(state.sessions||[]).slice().reverse();$('#journeyList').innerHTML=renderJourneySessions(filtered)});
  /* Library folder management */
  $('#createFolderBtn')?.addEventListener('click',async()=>{const name=prompt('Folder name:');if(!name)return;try{await api('/api/library/folders','POST',{name});state=await api('/api/state');toast('Folder created');render('library')}catch(x){toast(x.message)}});
  $$('[data-rename-folder]').forEach(btn=>btn.onclick=async e=>{e.stopPropagation();const id=btn.dataset.renameFolder;const name=prompt('New folder name:');if(!name)return;try{await api('/api/library/folders/rename','POST',{id,name});state=await api('/api/state');toast('Folder renamed');render('library')}catch(x){toast(x.message)}});
  $$('[data-delete-folder]').forEach(btn=>btn.onclick=async e=>{e.stopPropagation();const id=btn.dataset.deleteFolder;if(!confirm('Delete this folder?'))return;try{await api('/api/library/folders/delete','POST',{id});state=await api('/api/state');toast('Folder deleted');render('library')}catch(x){toast(x.message)}});
  $$('[data-rename-file]').forEach(btn=>btn.onclick=async()=>{const id=btn.dataset.renameFile;const name=prompt('New file name:');if(!name)return;try{await api('/api/library/rename','POST',{id,name});state=await api('/api/state');toast('File renamed');render('library')}catch(x){toast(x.message)}});
  $$('[data-delete-file]').forEach(btn=>btn.onclick=async()=>{const id=btn.dataset.deleteFile;if(!confirm('Delete this file?'))return;try{await api('/api/library/delete','POST',{id});state=await api('/api/state');toast('File deleted');render('library')}catch(x){toast(x.message)}});
  /* Library quota */
  if(view==='library'){api('/api/library/quota').then(q=>{const used=Math.round(q.usedBytes/1024);const limit=Math.round(q.limitBytes/1024);const pct=Math.round(q.usedBytes/q.limitBytes*100);const el=$('#libraryQuota');if(el)el.innerHTML=`<div class="quota-bar"><i style="width:${pct}%"></i></div><span class="label">${used} KB / ${limit} KB used (${pct}%)</span>`;const info=$('#storageInfo');if(info)info.innerHTML=`<p class="muted">${used} KB used of ${limit} KB</p>`}).catch(()=>{})}
  /* Analytics charts */
  if(view==='analytics'){drawDailyChart();drawCalendar();api('/api/analytics').then(analyticsData=>{const minutes=document.querySelector('#distractionMinutes');const note=document.querySelector('#distractionNote');const breakdown=document.querySelector('#distractionBreakdown');if(minutes)minutes.innerHTML=`${Number(analyticsData.distractionMinutes||0).toFixed(2)}<small> min</small>`;if(note)note.textContent=`${analyticsData.distractionSeconds||0}s confirmed events`;if(breakdown){const labels={face_not_detected:'Face absent',phone_detected:'Phone detected',object_detected:'Other object detected',eyes_closed:'Eyes closed',looking_away:'Looking away',away_from_window:'Away from window'};const rows=Object.entries(analyticsData.distractionByType||{}).filter(([,seconds])=>seconds>0);breakdown.innerHTML=rows.length?rows.map(([type,seconds])=>`<div class="item"><span>${labels[type]||escapeHtml(type)}</span><b>${(Number(seconds)/60).toFixed(2)} min</b></div>`).join(''):'No confirmed distraction events yet.'}}).catch(()=>{const note=document.querySelector('#distractionNote');if(note)note.textContent='Unavailable';const breakdown=document.querySelector('#distractionBreakdown');if(breakdown)breakdown.textContent='Distraction data unavailable'})}
  /* Settings */
  if(view==='settings'){
    api('/api/tutor/status').then(s=>{const el=$('#settingsOllamaStatus');const badge=$('#settingsOllamaBadge');if(el)el.textContent=s.available?`Connected to ${s.model}`:(s.reason||'Not configured');if(badge){badge.textContent=s.available?'Connected':'Unavailable';badge.className='badge '+(s.available?'success':'warning')}}).catch(()=>{});
    api('/api/environment').then(e=>{const el=$('#environmentInfo');if(el)el.innerHTML=`<div class="signal-card"><p>Time: ${e.timeOfDay}<br>Season: <b>${e.season[0].toUpperCase()+e.season.slice(1)}</b><br>Weather: ${e.weather}<br>Theme: ${e.theme}${e.festival?'<br>Today: '+escapeHtml(e.festival):''}</p></div>`;const calendar=$('#festivalCalendar');if(calendar)calendar.innerHTML='<h3>Upcoming festivals</h3>'+((e.upcomingFestivals||[]).map(f=>`<div class="festival-item"><span>🎉</span><div><b>${escapeHtml(f.name)}</b><small>${new Date(f.date+'T00:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</small></div></div>`).join('')||'<p class="muted">No upcoming festivals listed.</p>')}).catch(()=>{});
    $('#backupBtn')?.addEventListener('click',async()=>{try{const data=await api('/api/backup');const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='mentora-backup-'+new Date().toISOString().slice(0,10)+'.json';link.click();URL.revokeObjectURL(link.href);toast('Backup downloaded')}catch(x){toast(x.message)}});
    $('#restoreFile')?.addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const text=await file.text();const data=JSON.parse(text);await api('/api/restore','POST',data);state=await api('/api/state');toast('Data restored successfully');render('settings')}catch(x){toast(x.message)}});
  }
  /* Tutor status */
  if(view==='tutor'){
    api('/api/tutor/status').then(s=>{const el=$('#tutorStatus');if(el){el.textContent=s.available?`AI connected: ${s.model}`:(s.reason||'AI unavailable — answers will use document retrieval only');el.className='badge '+(s.available?'success':'warning')}}).catch(()=>{});
    api('/api/tutor/history').then(msgs=>{const el=$('#tutorHistory');if(el&&msgs.length){el.innerHTML='<h3 style="margin-top:16px">Recent conversations</h3><div class="tutor-history">'+msgs.slice(-10).map(m=>`<div class="tutor-msg ${m.role}"><p>${escapeHtml(m.content.slice(0,300))}</p><div class="meta">${escapeHtml(m.provider)} · ${fmtDate(m.createdAt)}</div></div>`).join('')+'</div>'}}).catch(()=>{});
  }
}

/* Focus bindings */
function focusBind(){
  $('#cameraBtn').onclick=async()=>{if(monitor.camera){monitor.camera.getTracks().forEach(t=>t.stop());monitor.camera=null;$('#cameraBtn').textContent='Enable camera';signal('cameraSignal','Camera off',false);return}try{monitor.camera=await navigator.mediaDevices.getUserMedia({video:true});$('#cameraPreview').srcObject=monitor.camera;$('#cameraBtn').textContent='Disable camera';signal('cameraSignal','Camera on',true);$('#signalText').textContent='Camera active. Local video availability is being monitored; no image is uploaded.';toast('Camera permission granted')}catch(e){signal('cameraSignal','Camera blocked',false);const reason=e?.name==='NotAllowedError'?'Camera permission is denied. Allow camera access in the browser site settings, then retry.':e?.name==='NotReadableError'?'Camera is busy in another app. Close it, then retry.':'Camera could not start. Check the device and retry.';$('#signalText').textContent=reason;const errorNode=document.querySelector('#diagError');if(errorNode)errorNode.textContent=e?.name||'camera error';toast(reason)}};
  $('#micBtn').onclick=async()=>{if(monitor.mic){monitor.mic.getTracks().forEach(t=>t.stop());monitor.mic=null;$('#micBtn').textContent='Enable microphone';signal('micSignal','Mic off',false);return}try{monitor.mic=await navigator.mediaDevices.getUserMedia({audio:true});$('#micBtn').textContent='Disable microphone';signal('micSignal','Mic on',true);$('#signalText').textContent='Microphone active. Audio input is local and not recorded.';toast('Microphone permission granted')}catch(e){toast('Microphone permission was not granted')}};
  $('#pauseMonitor').onclick=()=>{monitor.paused=!monitor.paused;$('#pauseMonitor').textContent=monitor.paused?'Resume signals':'Pause signals';$('#signalText').textContent=monitor.paused?'Monitoring paused by you.':'Monitoring signals resumed.'};
  $('#clearMonitor').onclick=()=>{monitor.camera?.getTracks().forEach(t=>t.stop());monitor.mic?.getTracks().forEach(t=>t.stop());monitor.camera=null;monitor.mic=null;monitor.paused=false;toast('Monitor state cleared')};
  if(active)timer();
}
function signal(id,text,on){const e=$('#'+id);if(!e)return;e.textContent=text;e.classList.toggle('on',on);e.classList.toggle('off',!on)}
function timer(){clearInterval(monitor.timer);if(active)monitor.timer=setInterval(()=>{monitor.seconds++;if($('#sessionTimer'))$('#sessionTimer').textContent=fmt(monitor.seconds)},1000)}

/* Animation bindings - base version; enhancements.js overrides with engine */
function animationBind(){const c=$('#animationCanvas'),x=c?.getContext('2d');if(!x)return;let step=0,playing=false,timer;
  const draw=()=>{x.clearRect(0,0,c.width,c.height);x.fillStyle='#f7f8fc';x.fillRect(0,0,c.width,c.height);const type=$('#animationSelect').value;x.fillStyle='#172033';x.font='16px system-ui';x.fillText(type==='binary'?'Binary Search':type==='sorting'?'Bubble Sort':type==='network'?'Network Packet Transmission':type==='cpu'?'CPU Instruction Cycle':'Neural Network Forward Pass',28,35);x.fillStyle='#6657e8';x.fillText('Step '+(step+1),28,55);$('#animationCaption').textContent='Step '+(step+1)+': observe the trusted educational template.'};
  const next=()=>{step=(step+1)%8;draw()};
  $('#animationPlay').onclick=()=>{playing=!playing;$('#animationPlay').textContent=playing?'❚❚ Pause':'▶ Play';clearInterval(timer);if(playing)timer=setInterval(next,600)};
  $('#animationStep').onclick=next;$('#animationReset').onclick=()=>{step=0;draw()};$('#animationSelect').onchange=()=>{step=0;draw()};draw()}

/* Daily chart */
function drawDailyChart(){
  const canvas=$('#dailyChart');if(!canvas)return;const ctx=canvas.getContext('2d');
  const completed=(state.sessions||[]).filter(s=>s.endedAt);
  const daily={};completed.forEach(s=>{const d=s.startedAt?.slice(0,10);if(d)daily[d]=(daily[d]||0)+(s.durationMinutes||0)});
  const days=[];const now=new Date();for(let i=13;i>=0;i--){const d=new Date(now);d.setDate(d.getDate()-i);days.push(d.toISOString().slice(0,10))}
  const values=days.map(d=>daily[d]||0);const max=Math.max(...values,1);
  const w=canvas.width=canvas.parentElement?.offsetWidth||760;const h=canvas.height=200;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#f7f8fc';ctx.fillRect(0,0,w,h);
  const barW=Math.max(8,w/days.length-6);
  days.forEach((d,i)=>{const v=values[i];const barH=Math.max(2,v/max*(h-40));const x=10+i*(barW+4);ctx.fillStyle=v>0?'#6657e8':'#dfe4f1';ctx.fillRect(x,h-barH-20,barW,barH);ctx.fillStyle='#718096';ctx.font='9px system-ui';ctx.textAlign='center';ctx.fillText(d.slice(5),x+barW/2,h-6)});
}

/* Study calendar */
function drawCalendar(){
  const el=$('#studyCalendar');if(!el)return;
  const completed=(state.sessions||[]).filter(s=>s.endedAt);
  const activeDates=new Set(completed.map(s=>s.startedAt?.slice(0,10)));
  const now=new Date();const year=now.getFullYear();const month=now.getMonth();
  const firstDay=new Date(year,month,1).getDay();const daysInMonth=new Date(year,month+1,0).getDate();
  const today=now.toISOString().slice(0,10);
  let html='<div class="calendar-grid">';
  ['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(d=>{html+=`<div class="calendar-day header">${d}</div>`});
  for(let i=0;i<firstDay;i++)html+='<div class="calendar-day"></div>';
  for(let d=1;d<=daysInMonth;d++){const dateStr=`${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;const isActive=activeDates.has(dateStr);const isToday=dateStr===today;html+=`<div class="calendar-day${isActive?' active':''}${isToday?' today':''}">${d}</div>`}
  html+='</div>';el.innerHTML=html;
}

/* Theme */
function theme(){$('body').classList.toggle('dark');localStorage.setItem('mentoraDark',$('body').classList.contains('dark')?'1':'0')}

/* Init */
$$('.nav').forEach(b=>b.onclick=()=>render(b.dataset.view));$('#themeBtn').onclick=theme;
if(localStorage.getItem('mentoraDark')==='1')document.body.classList.add('dark');
load();
