/* MENTORA · enhancements.js — Progressive enhancements and CV integration */
(() => {
  /* ── Styles ── */
  const style = document.createElement('style');
  style.textContent = '.muted,.label,.signal-card,.toggle-line,.animation-controls label,.brand small,.profile-chip small,h3 small{color:#566174!important}.nav{color:#4f5b6c!important}.pill{color:#1c6b4c!important}';
  document.head.appendChild(style);

  if (!globalThis.MentoraAnimationEngine) {
    const engineScript = document.createElement('script');
    engineScript.src = '/animation-engine.js';
    engineScript.onload = () => setTimeout(() => enhanceAnimations(), 0);
    document.head.appendChild(engineScript);
  }

  /* ── State ── */
  let warningTimer = null;
  let warningCooldown = 0;
  let hiddenSince = 0;
  let faceTimer = null;
  let noiseTimer = null;
  let noiseContext = null;
  let noiseAnalyser = null;
  let noiseSource = null;
  let diagnosticTimer = null;
  let warningStage = 0;
  let warningHistory = [];

  const active = () => state?.sessions?.find((session) => !session.endedAt);

  /* ── Two-stage warning system ── */
  const showWarning = (level, message) => {
    const preferences = globalThis.mentoraWarningPreferences || { cooldownSeconds: 15, volume: 0.04, muted: false, sensitivity: 0.7 };
    const warningText = `${level === 1 ? 'Gentle reminder' : 'Focus check'} · ${message}`;
    const liveWarning = document.querySelector('#liveWarning');
    if (liveWarning) { liveWarning.hidden = false; liveWarning.textContent = warningText; }
    const now = Date.now();
    if (now < warningCooldown) return;
    warningCooldown = now + preferences.cooldownSeconds * 1000;
    warningHistory.push({ level, message, timestamp: new Date().toISOString() });
    if (warningHistory.length > 50) warningHistory.shift();
    if (typeof api === 'function') api('/api/warnings/event', 'POST', { level, message }).catch(() => {});

    const box = document.createElement('div');
    box.className = 'focus-warning';
    box.textContent = `${level === 1 ? '🔔 Gentle reminder' : '⚠ Focus check'} · ${message}`;
    document.body.appendChild(box);
    setTimeout(() => box.remove(), level === 1 ? 3000 : 4500);

    if (level === 2 && !preferences.muted && window.AudioContext) {
      try {
        const audio = new AudioContext();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = preferences.sound === 'chime' ? 880 : 660;
        gain.gain.value = preferences.volume;
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.18);
      } catch { /* Audio unavailable */ }
    }
  };

  const logActivity = (type, confidence) => {
    const session = active();
    if (session && typeof api === 'function') {
      api('/api/activity', 'POST', { sessionId: session.id, type, confidence }).catch(() => {});
    }
  };

  /* ── Library upload — supports PDF, DOCX, PPTX, TXT, MD ── */
  const enhanceLibrary = () => {
    if (!document.querySelector('h1')?.textContent.includes('My Library') || document.querySelector('#uploadForm')) return;
    const form = document.querySelector('#libraryForm');
    if (!form) return;
    const upload = document.createElement('form');
    upload.id = 'uploadForm';
    upload.className = 'upload-box';
    upload.innerHTML = '<b>Upload a private document</b><p class="muted">PDF, TXT, Markdown, DOCX or PPTX · maximum 10 MB</p><input type="file" accept=".pdf,.txt,.md,.docx,.pptx,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation" required><button class="primary">Upload document</button><span class="label" id="uploadStatus"></span>';
    form.parentElement.insertBefore(upload, form);
    upload.addEventListener('submit', (event) => {
      event.preventDefault();
      const file = upload.querySelector('input').files[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { toast('File is larger than 10 MB.'); return; }
      const mimeType = detectMimeType(file);
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const status = document.querySelector('#uploadStatus');
          if (status) status.textContent = 'Uploading locally…';
          await api('/api/library/upload', 'POST', { name: file.name, mimeType, content: reader.result });
          if (status) status.textContent = 'Uploaded securely';
          toast('Document added to your library');
          state = await api('/api/state');
          render('library');
        } catch (error) {
          const status = document.querySelector('#uploadStatus');
          if (status) status.textContent = error.message;
        }
      };
      reader.readAsDataURL(file);
    });
  };

  /* ── Syllabus upload — supports ALL formats ── */
  const enhanceSyllabus = () => {
    if (!document.querySelector('h1')?.textContent.includes('My Learning') || document.querySelector('#syllabusUpload')) return;
    const form = document.querySelector('#syllabusForm');
    if (!form) return;
    const upload = document.createElement('form');
    upload.id = 'syllabusUpload';
    upload.className = 'upload-box';
    upload.innerHTML = '<b>Extract topics from a document</b><p class="muted">Upload PDF, DOCX, PPTX, TXT, or Markdown. Source lines are preserved as topics.</p><input type="file" accept=".pdf,.txt,.md,.docx,.pptx,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation" required><button class="primary">Extract syllabus topics</button><span class="label" id="syllabusUploadStatus"></span>';
    form.parentElement.insertBefore(upload, form);
    upload.addEventListener('submit', (event) => {
      event.preventDefault();
      const file = upload.querySelector('input').files[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { toast('File is larger than 10 MB.'); return; }
      const mimeType = detectMimeType(file);
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const status = document.querySelector('#syllabusUploadStatus');
          if (status) status.textContent = 'Extracting source topics...';
          await api('/api/syllabus/upload', 'POST', { name: file.name, mimeType, content: reader.result });
          if (status) status.textContent = 'Topics extracted';
          toast('Syllabus topics added');
          state = await api('/api/state');
          render('learning');
        } catch (error) {
          const status = document.querySelector('#syllabusUploadStatus');
          if (status) status.textContent = error.message;
        }
      };
      reader.readAsDataURL(file);
    });
  };

  /* ── Detect MIME type from file extension and File.type ── */
  function detectMimeType(file) {
    if (file.type && file.type !== 'application/octet-stream') return file.type;
    const ext = file.name.toLowerCase().split('.').pop();
    const map = {
      'pdf': 'application/pdf',
      'txt': 'text/plain',
      'md': 'text/markdown',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    };
    return map[ext] || 'text/plain';
  }

  /* ── Enhanced animation renderer — all 10 simulations ── */
  const enhanceAnimations = () => {
    const canvas = document.querySelector('#animationCanvas');
    if (!canvas || document.querySelector('#animationEngineControls') || !globalThis.MentoraAnimationEngine) return;
    const select = document.querySelector('#animationSelect');
    const controls = document.querySelector('.animation-controls');
    if (!select || !controls) return;

    select.innerHTML = globalThis.MentoraAnimationEngine.definitions.map(definition => `<option value="${definition.id}">${definition.title}</option>`).join('');
    const extra = document.createElement('span');
    extra.id = 'animationEngineControls';
    extra.innerHTML = '<button class="secondary" id="animationBack">Step back</button><label>Zoom <input id="animationZoom" type="range" min="0.6" max="2" step="0.1" value="1"></label><button class="secondary" id="animationExplain">Explain this step</button><button class="secondary" id="animationAsk">Ask AI about this</button><span class="label" id="animationExplainText"></span>';
    controls.appendChild(extra);

    const ctx = canvas.getContext('2d');
    let simulation = globalThis.MentoraAnimationEngine.create(select.value);
    let timer = null;

    const drawSimulation = () => {
      const st = simulation.state;
      const w = canvas.width / st.zoom;
      const h = canvas.height / st.zoom;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(st.zoom, st.zoom);
      ctx.fillStyle = document.body.classList.contains('dark') ? '#1b2030' : '#f7f8fc';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = document.body.classList.contains('dark') ? '#f3f5fb' : '#172033';
      ctx.font = 'bold 16px system-ui';
      ctx.fillText(simulation.definition.title, 28, 30);
      ctx.font = '13px system-ui';
      ctx.fillText(`Step ${st.index + 1} of ${simulation.definition.frames.length}`, 28, 52);

      const values = st.values.length ? st.values : [0];
      const type = simulation.definition.id;

      /* Type-specific rendering */
      if (type === 'binary') {
        drawArraySearch(ctx, values, st.active, w, h);
      } else if (type === 'bubble' || type === 'merge') {
        drawSortBars(ctx, values, st.active, w, h, type);
      } else if (type === 'cpu' || type === 'tcp') {
        drawPipeline(ctx, values, st.active, w, h, type === 'cpu' ? ['Fetch', 'Decode', 'Execute', 'Store'] : ['App', 'TCP', 'IP', 'Link']);
      } else if (type === 'round-robin' || type === 'fcfs') {
        drawScheduler(ctx, values, st.active, w, h, type);
      } else if (type === 'neural') {
        drawNeuralNet(ctx, values, st.active, w, h);
      } else if (type === 'circuit') {
        drawCircuit(ctx, values, st.active, w, h);
      } else if (type === 'math') {
        drawMathFunction(ctx, values, st.active, w, h);
      } else {
        drawGenericBars(ctx, values, st.active, w, h);
      }

      ctx.restore();
      const caption = document.querySelector('#animationCaption');
      if (caption) caption.textContent = st.description;
    };

    /* Drawing helpers for each simulation type */
    function drawArraySearch(ctx, values, active, w, h) {
      const cellW = Math.min(60, (w - 80) / values.length - 4);
      values.forEach((v, i) => {
        const x = 40 + i * (cellW + 4);
        const y = 100;
        ctx.fillStyle = active.includes(i) ? '#6657e8' : '#dfe4f1';
        ctx.beginPath(); ctx.roundRect(x, y, cellW, 50, 8); ctx.fill();
        ctx.fillStyle = active.includes(i) ? '#fff' : '#172033';
        ctx.font = '14px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(String(v), x + cellW / 2, y + 30);
        ctx.fillStyle = '#718096'; ctx.font = '10px system-ui';
        ctx.fillText(String(i), x + cellW / 2, y + 48);
      });
      ctx.textAlign = 'left';
      /* Search range indicator */
      if (active.length) {
        const start = Math.min(...active);
        const end = Math.max(...active);
        ctx.strokeStyle = '#6657e8'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(38 + start * (cellW + 4), 96, (end - start + 1) * (cellW + 4) - 2, 58, 10);
        ctx.stroke();
      }
    }

    function drawSortBars(ctx, values, active, w, h, type) {
      const max = Math.max(...values, 1);
      const barW = Math.max(20, (w - 80) / values.length - 6);
      values.forEach((v, i) => {
        const barH = Math.max(8, v / max * 150);
        const x = 40 + i * (barW + 6);
        const y = h - 40 - barH;
        ctx.fillStyle = active.includes(i) ? '#6657e8' : '#9e9af6';
        ctx.beginPath(); ctx.roundRect(x, y, barW, barH, 4); ctx.fill();
        ctx.fillStyle = '#172033'; ctx.font = '12px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(String(v), x + barW / 2, h - 24);
      });
      ctx.textAlign = 'left';
      /* Comparison arrows */
      if (active.length === 2 && type === 'bubble') {
        const x1 = 40 + active[0] * (barW + 6) + barW / 2;
        const x2 = 40 + active[1] * (barW + 6) + barW / 2;
        ctx.strokeStyle = '#e85757'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x1, h - 14); ctx.lineTo(x2, h - 14); ctx.stroke();
        ctx.fillStyle = '#e85757'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('↔', (x1 + x2) / 2, h - 10);
        ctx.textAlign = 'left';
      }
    }

    function drawPipeline(ctx, values, active, w, h, labels) {
      const boxW = Math.min(130, (w - 80) / labels.length - 20);
      labels.forEach((label, i) => {
        const x = 40 + i * (boxW + 30);
        const y = 100;
        ctx.fillStyle = active.includes(i) ? '#6657e8' : '#dfe4f1';
        ctx.beginPath(); ctx.roundRect(x, y, boxW, 60, 12); ctx.fill();
        ctx.fillStyle = active.includes(i) ? '#fff' : '#172033';
        ctx.font = '13px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(label, x + boxW / 2, y + 35);
        /* Arrow */
        if (i < labels.length - 1) {
          ctx.strokeStyle = '#a8b0c4'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x + boxW + 4, y + 30); ctx.lineTo(x + boxW + 24, y + 30); ctx.stroke();
          ctx.fillStyle = '#a8b0c4';
          ctx.beginPath(); ctx.moveTo(x + boxW + 24, y + 25); ctx.lineTo(x + boxW + 30, y + 30); ctx.lineTo(x + boxW + 24, y + 35); ctx.fill();
        }
      });
      ctx.textAlign = 'left';
    }

    function drawScheduler(ctx, values, active, w, h, type) {
      const labels = values.map((_, i) => `P${i + 1}`);
      const maxV = Math.max(...values, 1);
      const barW = Math.min(100, (w - 80) / values.length - 10);
      labels.forEach((label, i) => {
        const x = 40;
        const y = 80 + i * 55;
        ctx.fillStyle = '#172033'; ctx.font = 'bold 13px system-ui';
        ctx.fillText(label, x, y + 20);
        const totalW = w - 120;
        const filled = values[i] / maxV * totalW;
        ctx.fillStyle = active.includes(i) ? '#6657e8' : '#dfe4f1';
        ctx.beginPath(); ctx.roundRect(x + 40, y, totalW, 30, 6); ctx.fill();
        ctx.fillStyle = active.includes(i) ? '#4a3fc0' : '#9e9af6';
        ctx.beginPath(); ctx.roundRect(x + 40, y, filled, 30, 6); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '11px system-ui';
        ctx.fillText(`${values[i]} remaining`, x + 48, y + 20);
      });
    }

    function drawNeuralNet(ctx, values, active, w, h) {
      const layers = [[0, 1, 2], [3, 4, 5], [6]];
      const layerX = [w * 0.2, w * 0.5, w * 0.8];
      const radius = 22;
      /* Draw connections first */
      ctx.strokeStyle = '#dfe4f1'; ctx.lineWidth = 1;
      for (let l = 0; l < layers.length - 1; l++) {
        for (const from of layers[l]) {
          for (const to of layers[l + 1]) {
            const y1 = 90 + layers[l].indexOf(from) * 55;
            const y2 = 90 + layers[l + 1].indexOf(to) * 55;
            ctx.beginPath(); ctx.moveTo(layerX[l] + radius, y1); ctx.lineTo(layerX[l + 1] - radius, y2); ctx.stroke();
          }
        }
      }
      /* Draw neurons */
      layers.forEach((layer, l) => {
        layer.forEach((nodeIdx, n) => {
          const x = layerX[l];
          const y = 90 + n * 55;
          ctx.fillStyle = active.includes(nodeIdx) ? '#6657e8' : '#dfe4f1';
          ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = active.includes(nodeIdx) ? '#fff' : '#172033';
          ctx.font = '11px system-ui'; ctx.textAlign = 'center';
          const val = nodeIdx < values.length ? values[nodeIdx] : 0;
          ctx.fillText(String(val), x, y + 4);
        });
      });
      ctx.textAlign = 'left';
      /* Layer labels */
      ctx.fillStyle = '#718096'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('Input', layerX[0], h - 20);
      ctx.fillText('Hidden', layerX[1], h - 20);
      ctx.fillText('Output', layerX[2], h - 20);
      ctx.textAlign = 'left';
    }

    function drawCircuit(ctx, values, active, w, h) {
      const components = [
        { label: 'Switch', x: w * 0.15, y: 130 },
        { label: 'Resistor', x: w * 0.5, y: 130 },
        { label: 'Lamp', x: w * 0.8, y: 130 }
      ];
      /* Draw wires */
      ctx.strokeStyle = values[0] ? '#6657e8' : '#a8b0c4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(components[0].x + 50, components[0].y);
      ctx.lineTo(components[1].x - 30, components[1].y);
      ctx.moveTo(components[1].x + 50, components[1].y);
      ctx.lineTo(components[2].x - 30, components[2].y);
      ctx.stroke();
      /* Battery return wire */
      ctx.beginPath();
      ctx.moveTo(components[0].x - 30, components[0].y);
      ctx.lineTo(components[0].x - 30, components[0].y + 80);
      ctx.lineTo(components[2].x + 50, components[0].y + 80);
      ctx.lineTo(components[2].x + 50, components[2].y);
      ctx.stroke();
      /* Components */
      components.forEach((comp, i) => {
        ctx.fillStyle = active.includes(i) ? '#6657e8' : '#dfe4f1';
        ctx.beginPath(); ctx.roundRect(comp.x - 30, comp.y - 25, 80, 50, 10); ctx.fill();
        ctx.fillStyle = active.includes(i) ? '#fff' : '#172033';
        ctx.font = '12px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(comp.label, comp.x + 10, comp.y + 5);
        if (comp.label === 'Lamp' && values[2]) {
          ctx.fillStyle = '#ffd700'; ctx.globalAlpha = 0.5;
          ctx.beginPath(); ctx.arc(comp.x + 10, comp.y - 35, 15, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
      });
      ctx.textAlign = 'left';
      /* Current indicator */
      if (values[0]) {
        ctx.fillStyle = '#f6a85d'; ctx.font = '11px system-ui';
        ctx.fillText('⚡ Current flowing', 40, h - 20);
      }
    }

    function drawMathFunction(ctx, values, active, w, h) {
      const plotW = w - 100;
      const plotH = h - 80;
      const originX = 50 + plotW / 2;
      const originY = 40 + plotH / 2;
      /* Axes */
      ctx.strokeStyle = '#a8b0c4'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(50, originY); ctx.lineTo(50 + plotW, originY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(originX, 40); ctx.lineTo(originX, 40 + plotH); ctx.stroke();
      /* Plot y = x² curve */
      ctx.strokeStyle = '#6657e8'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px <= plotW; px += 2) {
        const x = (px - plotW / 2) / (plotW / 4);
        const y = x * x;
        const plotY = originY - y * (plotH / 8);
        if (px === 0) ctx.moveTo(50 + px, plotY);
        else ctx.lineTo(50 + px, plotY);
      }
      ctx.stroke();
      /* Data points */
      const xVals = [-2, -1, 0, 1, 2];
      xVals.forEach((xv, i) => {
        const px = originX + xv * (plotW / 4);
        const py = originY - values[i] * (plotH / 8);
        ctx.fillStyle = active.includes(i) ? '#6657e8' : '#9e9af6';
        ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#172033'; ctx.font = '10px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(`(${xv},${values[i]})`, px, py - 10);
      });
      ctx.textAlign = 'left';
      /* Labels */
      ctx.fillStyle = '#718096'; ctx.font = '11px system-ui';
      ctx.fillText('y = x²', w - 70, 60);
    }

    function drawGenericBars(ctx, values, active, w, h) {
      const max = Math.max(...values, 1);
      const barW = Math.min(70, (w - 80) / values.length - 8);
      values.forEach((v, i) => {
        const barH = Math.max(8, v / max * 150);
        const x = 40 + i * (barW + 10);
        const y = h - 40 - barH;
        ctx.fillStyle = active.includes(i) ? '#6657e8' : '#9e9af6';
        ctx.fillRect(x, y, barW, barH);
        ctx.fillStyle = '#172033'; ctx.font = '12px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(String(v), x + barW / 2, h - 24);
      });
      ctx.textAlign = 'left';
    }

    const reset = () => { simulation = globalThis.MentoraAnimationEngine.create(select.value); drawSimulation(); };

    const play = document.querySelector('#animationPlay');
    const step = document.querySelector('#animationStep');
    const resetBtn = document.querySelector('#animationReset');
    const back = document.querySelector('#animationBack');
    const zoom = document.querySelector('#animationZoom');
    const speed = document.querySelector('#animationSpeed');
    const explain = document.querySelector('#animationExplain');
    const ask = document.querySelector('#animationAsk');
    const promptForm = document.querySelector('#animationPromptForm');
    const promptInput = document.querySelector('#animationPrompt');
    const promptStatus = document.querySelector('#animationPromptStatus');
    const chooseAnimation = prompt => {
      const text = String(prompt).toLowerCase();
      const matches = [
        ['binary', ['binary', 'search', 'find element', 'sorted array']],
        ['bubble', ['bubble sort', 'swap', 'compare adjacent']],
        ['merge', ['merge sort', 'divide and conquer', 'merge']],
        ['cpu', ['cpu', 'processor', 'instruction', 'fetch decode']],
        ['round-robin', ['round robin', 'time quantum', 'preemptive scheduling']],
        ['fcfs', ['fcfs', 'first come', 'queue scheduling']],
        ['neural', ['neural', 'machine learning', 'forward pass', 'prediction']],
        ['tcp', ['tcp', 'ip', 'packet', 'internet', 'network']],
        ['circuit', ['circuit', 'electric', 'current', 'voltage', 'resistor']],
        ['math', ['math', 'function', 'parabola', 'equation', 'y = x']]
      ];
      return matches.find(([, words]) => words.some(word => text.includes(word)))?.[0] || 'binary';
    };
    if (promptForm) promptForm.onsubmit = event => {
      event.preventDefault();
      const prompt = promptInput?.value.trim();
      if (!prompt) return;
      const selected = chooseAnimation(prompt);
      select.value = selected;
      reset();
      const definition = globalThis.MentoraAnimationEngine.definitions.find(item => item.id === selected);
      if (promptStatus) promptStatus.textContent = `Showing "${definition?.title || 'Binary Search'}" for your question. Use Play or Step forward to explore it.`;
    };

    if (play) play.onclick = () => {
      if (timer) { clearInterval(timer); timer = null; play.textContent = '▶ Play'; } else {
        play.textContent = '❚❚ Pause';
        timer = setInterval(() => {
          simulation.step(); drawSimulation();
          if (simulation.state.index === simulation.definition.frames.length - 1) {
            clearInterval(timer); timer = null; play.textContent = '▶ Play';
          }
        }, Math.max(120, 1100 - simulation.state.speed * 90));
      }
    };
    if (step) step.onclick = () => { simulation.step(); drawSimulation(); };
    if (resetBtn) resetBtn.onclick = reset;
    if (back) back.onclick = () => { simulation.back(); drawSimulation(); };
    if (zoom) zoom.oninput = e => { simulation.setZoom(e.target.value); drawSimulation(); };
    if (speed) speed.oninput = e => simulation.setSpeed(e.target.value);
    if (select) select.onchange = reset;
    if (explain) explain.onclick = () => {
      const el = document.querySelector('#animationExplainText');
      if (el) el.textContent = simulation.state.description;
    };
    if (ask) ask.onclick = async () => {
      try {
        const result = await api('/api/tutor', 'POST', { topic: `${simulation.definition.title}: ${simulation.state.description}` });
        const el = document.querySelector('#animationExplainText');
        if (el) el.textContent = result.answer;
      } catch (error) {
        const el = document.querySelector('#animationExplainText');
        if (el) el.textContent = error.message;
      }
    };
    drawSimulation();
  };

  /* ── Focus monitor diagnostics ── */
  const enhanceNoiseAndLimitations = () => {
    if (!document.querySelector('h1')?.textContent.includes('Focus Monitor') || document.querySelector('#monitorCapabilities')) return;
    const card = document.querySelector('.side-card');
    if (!card) return;
    const block = document.createElement('div');
    block.id = 'monitorCapabilities';
    block.className = 'signal-card';
    block.innerHTML = '<b>Live camera diagnostic</b><p>Camera status: <span id="diagCameraStatus">stopped</span><br>Permission: <span id="diagPermission">unknown</span><br>Face model: <span id="diagFaceModel">checking</span><br>Face status: <span id="diagFaceStatus">not running</span><br>Phone detection: <span id="diagPhoneStatus">checking</span><br>FPS: <span id="diagFps">0</span><br>Last error: <span id="diagError">none</span></p><p class="label">Face Mesh estimates eye closure and triggers a warning after consecutive closed-eye frames. Phone detection uses COCO-SSD. All results are estimates.</p>';
    card.appendChild(block);

    clearInterval(diagnosticTimer);
    let previousFrames = 0;
    let previousTime = performance.now();
    diagnosticTimer = setInterval(async () => {
      const video = document.querySelector('#cameraPreview');
      const stream = video?.srcObject;
      const cameraStatus = document.querySelector('#diagCameraStatus');
      const permission = document.querySelector('#diagPermission');
      const model = document.querySelector('#diagFaceModel');
      const face = document.querySelector('#diagFaceStatus');
      const phoneStatus = document.querySelector('#diagPhoneStatus');
      const fps = document.querySelector('#diagFps');

      if (cameraStatus) cameraStatus.textContent = stream && stream.getTracks?.().some(track => track.readyState === 'live') ? 'streaming locally' : 'stopped';
      if (permission && navigator.permissions) { try { permission.textContent = (await navigator.permissions.query({ name: 'camera' })).state; } catch { permission.textContent = 'browser-reported unavailable'; } }

      /* Check available models */
      const hasTFJS = Boolean(globalThis.MentoraCVModels);
      const hasBrowserFD = 'FaceDetector' in window;
      if (model) model.textContent = hasTFJS ? 'TensorFlow.js (available)' : hasBrowserFD ? 'Browser FaceDetector' : 'unavailable';
      if (phoneStatus) phoneStatus.textContent = hasTFJS && globalThis.MentoraCVModels?.phoneDetectionAvailable ? 'COCO-SSD ready' : 'unavailable';

      if (!stream || !video || video.readyState < 2) {
        if (face) face.textContent = 'waiting for explicit camera start';
        if (fps) fps.textContent = '0';
        return;
      }

      try {
        if ('getVideoPlaybackQuality' in video) {
          const quality = video.getVideoPlaybackQuality();
          const now = performance.now();
          const elapsed = Math.max(1, now - previousTime);
          if (fps) fps.textContent = ((quality.totalVideoFrames - previousFrames) * 1000 / elapsed).toFixed(1);
          previousFrames = quality.totalVideoFrames;
          previousTime = now;
        }
        /* Use TensorFlow.js models if available */
        if (hasTFJS && globalThis.MentoraCVModels?.detectFace) {
          const result = await globalThis.MentoraCVModels.detectFace(video);
          if (face) face.textContent = result.detected ? `face detected (${(result.confidence * 100).toFixed(0)}%)` : 'no face detected';
        } else if (hasBrowserFD) {
          const result = await new window.FaceDetector({ maxDetectedFaces: 1, fastMode: true }).detect(video);
          if (face) face.textContent = result.length ? 'face estimated locally' : 'no face estimated';
        } else if (face) face.textContent = 'model unavailable';
      } catch (error) {
        if (face) face.textContent = 'detection error';
        const errorNode = document.querySelector('#diagError');
        if (errorNode) errorNode.textContent = error instanceof Error ? error.message : 'camera diagnostic error';
      }
    }, 1000);

    /* Microphone noise analysis */
    clearInterval(noiseTimer);
    noiseTimer = setInterval(() => {
      if (!monitor.mic) {
        if (noiseContext) { noiseContext.close().catch(() => {}); noiseContext = null; noiseAnalyser = null; noiseSource = null; }
        return;
      }
      try {
        if (!noiseContext && window.AudioContext) {
          noiseContext = new AudioContext();
          noiseAnalyser = noiseContext.createAnalyser();
          noiseAnalyser.fftSize = 256;
          noiseSource = noiseContext.createMediaStreamSource(monitor.mic);
          noiseSource.connect(noiseAnalyser);
        }
        if (!noiseAnalyser) return;
        const data = new Uint8Array(noiseAnalyser.fftSize);
        noiseAnalyser.getByteTimeDomainData(data);
        const rms = Math.sqrt(data.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / data.length);
        const level = Math.min(1, rms * 3);
        logActivity('background_noise_estimate', Number(level.toFixed(3)));
        const signal = document.querySelector('#signalText');
        if (signal) signal.textContent = `Microphone noise estimate: ${(level * 100).toFixed(0)}%. Raw audio remains local and is not recorded.`;
      } catch {
        const signal = document.querySelector('#signalText');
        if (signal) signal.textContent = 'Microphone analyser is unavailable; audio is not recorded.';
      }
    }, 5000);
  };

  /* ── Warning preferences in settings ── */
  const enhanceWarningSettings = () => {
    if (!document.querySelector('h1')?.textContent.includes('Settings') || document.querySelector('#warningPreferences')) return;
    const card = document.querySelector('.view-card');
    if (!card) return;
    const block = document.createElement('div');
    block.id = 'warningPreferences';
    block.className = 'signal-card';
    block.innerHTML = '<b>Warning preferences</b><div class="form"><label>Grace period <input id="warningGrace" type="number" min="1" max="60" value="3"></label><label>Sound <select id="warningSound"><option value="beep">Beep</option><option value="chime">Chime</option></select></label><label>Volume <input id="warningVolume" type="range" min="0" max="1" step="0.01" value="0.04"></label><label>Cooldown <input id="warningCooldown" type="number" min="5" max="300" value="15"></label><label>Sensitivity <input id="warningSensitivity" type="range" min="0" max="1" step="0.05" value="0.7"></label><label><input id="warningMuted" type="checkbox"> Mute second warning</label><button class="secondary" id="saveWarningPreferences">Save warning preferences</button><span class="label" id="warningPreferenceStatus"></span></div>';
    card.appendChild(block);
    api('/api/warnings/preferences').then(preferences => {
      globalThis.mentoraWarningPreferences = preferences;
      const g = document.querySelector('#warningGrace'); if (g) g.value = preferences.gracePeriodSeconds;
      const s = document.querySelector('#warningSound'); if (s) s.value = preferences.sound;
      const v = document.querySelector('#warningVolume'); if (v) v.value = preferences.volume;
      const c = document.querySelector('#warningCooldown'); if (c) c.value = preferences.cooldownSeconds;
      const se = document.querySelector('#warningSensitivity'); if (se) se.value = preferences.sensitivity;
      const m = document.querySelector('#warningMuted'); if (m) m.checked = preferences.muted;
    }).catch(() => {});
    const saveBtn = document.querySelector('#saveWarningPreferences');
    if (saveBtn) saveBtn.onclick = async () => {
      try {
        const preferences = await api('/api/warnings/preferences', 'POST', {
          gracePeriodSeconds: document.querySelector('#warningGrace')?.value,
          sound: document.querySelector('#warningSound')?.value,
          volume: document.querySelector('#warningVolume')?.value,
          cooldownSeconds: document.querySelector('#warningCooldown')?.value,
          sensitivity: document.querySelector('#warningSensitivity')?.value,
          muted: document.querySelector('#warningMuted')?.checked
        });
        globalThis.mentoraWarningPreferences = preferences;
        const status = document.querySelector('#warningPreferenceStatus');
        if (status) status.textContent = 'Saved locally';
      } catch (error) {
        const status = document.querySelector('#warningPreferenceStatus');
        if (status) status.textContent = error.message;
      }
    };
  };

  /* ── Focus monitor with two-stage warnings ── */
  const enhanceFocus = () => {
    if (!document.querySelector('h1')?.textContent.includes('Focus Monitor') || document.querySelector('#warningLog')) return;
    if (!globalThis.mentoraWarningPreferences) api('/api/warnings/preferences').then(p => { globalThis.mentoraWarningPreferences = p; }).catch(() => {});
    api('/api/warnings/history').then(events => { warningHistory = Array.isArray(events) ? events.slice(-50) : warningHistory; }).catch(() => {});
    const card = document.querySelector('.side-card');
    if (!card) return;
    const block = document.createElement('div');
    block.id = 'warningLog';
    block.className = 'signal-card';
    block.innerHTML = '<b>Warning policy</b><p>Stage 1: Gentle reminder after grace period.<br>Stage 2: Sound + cooldown after repeated inattention.</p><div id="warningHistoryList"></div>';
    card.appendChild(block);

    /* Camera presence logging */
    clearInterval(warningTimer);
    warningTimer = setInterval(() => {
      const video = document.querySelector('#cameraPreview');
      if (active() && video && video.srcObject && video.readyState >= 2) logActivity('camera_presence', 0.82);
    }, 10000);

    /* Face detection during sessions */
    clearInterval(faceTimer);
    let consecutiveNoFace = 0;
    let consecutiveEyesClosed = 0;
    faceTimer = setInterval(async () => {
      const video = document.querySelector('#cameraPreview');
      if (!active() || !video?.srcObject || video.readyState < 2 || monitor.paused) return;

      let faceDetected = false;
      let faceResult = null;
      let phoneResult = null;
      let attentionResult = null;
      try {
        /* Prefer TensorFlow.js */
        if (globalThis.MentoraCVModels?.detectFace) {
          const result = await globalThis.MentoraCVModels.detectFace(video);
          faceResult = result;
          faceDetected = result.detected;
          logActivity(result.detected ? 'face_presence' : 'face_not_detected', result.confidence);
          /* Phone detection */
          if (globalThis.MentoraCVModels?.detectPhone) {
            phoneResult = await globalThis.MentoraCVModels.detectPhone(video);
            if (phoneResult.detected) {
              logActivity('phone_detected', phoneResult.confidence);
              showWarning(2, `Phone detected (${Math.round(phoneResult.confidence * 100)}% confidence).`);
            } else {
              const distractingObjects = (phoneResult.objects ?? []).filter(object => object.class !== 'person');
              if (distractingObjects.length) {
                const object = distractingObjects[0];
                logActivity('object_detected', object.confidence);
                showWarning(2, `${object.class} detected (${Math.round(object.confidence * 100)}% confidence).`);
              }
            }
          }
          if (globalThis.MentoraCVModels.detectAttention) {
            attentionResult = await globalThis.MentoraCVModels.detectAttention(video);
            if (attentionResult.eyesClosed) {
              consecutiveEyesClosed++;
              logActivity('eyes_closed', attentionResult.confidence);
              if (consecutiveEyesClosed >= 2) showWarning(2, 'Eyes appear closed. Please take a short break or refocus.');
            } else {
              consecutiveEyesClosed = 0;
            }
          }
        } else if ('FaceDetector' in window) {
          const detector = new window.FaceDetector({ maxDetectedFaces: 1, fastMode: true });
          const faces = await detector.detect(video);
          faceDetected = faces.length > 0;
          logActivity(faceDetected ? 'face_presence' : 'face_not_detected', faceDetected ? 0.86 : 0.62);
        }
      } catch { /* Detection error — maintain privacy fallback */ }

      if (globalThis.MentoraCVModels?.drawOverlays) globalThis.MentoraCVModels.drawOverlays(document.querySelector('#cvOverlay'), faceResult, phoneResult, video.videoWidth, video.videoHeight);
      const analysis = document.querySelector('#cvAnalysis');
      if (analysis) {
        const faceCount = faceResult?.faceCount ?? faceResult?.faces?.length ?? 0;
        const faceText = faceCount ? `${faceCount} face${faceCount === 1 ? '' : 's'}` : 'No face';
        const objectText = phoneResult?.objects?.length ? phoneResult.objects.map(object => `${object.class} (${Math.round(object.confidence * 100)}%)`).join(', ') : 'Nothing else';
        const phoneText = phoneResult?.detected ? `Phone (${Math.round(phoneResult.confidence * 100)}%)` : 'No phone';
        const eyeText = attentionResult?.available ? (attentionResult.eyesClosed ? 'Eyes closed' : 'Eyes open') : 'Eyes unavailable';
        analysis.textContent = `Detected: ${faceText}; ${objectText}; ${phoneText}; ${eyeText}.`;
      }
      const signal = document.querySelector('#signalText');
      if (faceDetected) {
        consecutiveNoFace = 0;
        warningStage = 0;
        if (signal) signal.textContent = 'Face presence detected locally. No image is uploaded.';
      } else {
        consecutiveNoFace++;
        const prefs = globalThis.mentoraWarningPreferences || { gracePeriodSeconds: 3, sensitivity: 0.7 };
        const graceFrames = Math.max(1, Math.round(prefs.gracePeriodSeconds / 2.5));
        if (consecutiveNoFace >= graceFrames) {
          if (warningStage === 0) {
            showWarning(1, 'No face detected — are you still at your desk?');
            warningStage = 1;
          } else if (consecutiveNoFace >= graceFrames * 2 && warningStage === 1) {
            showWarning(2, 'You appear to have been away for a while. Take a mindful break if needed.');
            warningStage = 2;
          }
        }
        if (signal) signal.textContent = 'No face detected in the current frame; this is an estimate, not a distraction verdict.';
      }

      /* Update warning history display */
      const historyList = document.querySelector('#warningHistoryList');
      if (historyList && warningHistory.length) {
        historyList.innerHTML = warningHistory.slice(-5).reverse().map(w =>
          `<div class="label">${w.level === 1 ? '🔔' : '⚠'} ${w.message.slice(0, 60)} · ${new Date(w.timestamp).toLocaleTimeString()}</div>`
        ).join('');
      }
    }, 2500);
  };

  /* ── Export functionality ── */
  const download = (filename, content, type) => {
    const blob = new Blob([content], { type });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const enhanceExports = () => {
    const title = document.querySelector('h1')?.textContent || '';
    if (!title.includes('Study Journey') && !title.includes('Analytics')) return;
    const card = document.querySelector('.view-card');
    if (!card || card.querySelector('.export-actions')) return;
    const actions = document.createElement('div');
    actions.className = 'export-actions';
    actions.innerHTML = '<button class="secondary">Export CSV</button><button class="secondary">Print / Save PDF</button>';
    card.querySelector('h2')?.after(actions);
    actions.children[0].onclick = () => {
      const rows = [['subject', 'started_at', 'ended_at', 'duration_minutes'], ...(state.sessions || []).map(s => [s.subject, s.startedAt, s.endedAt || '', s.durationMinutes || 0])];
      download('mentora-study-history.csv', rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n'), 'text/csv');
      toast('CSV export downloaded');
    };
    actions.children[1].onclick = () => window.print();
  };

  /* ── Tab visibility detection ── */
  document.addEventListener('visibilitychange', () => {
    if (!active()) return;
    if (document.hidden) {
      hiddenSince = Date.now();
      showWarning(1, 'Your study window is in the background.');
      setTimeout(() => {
        if (document.hidden && Date.now() - hiddenSince >= 7000) {
          showWarning(2, 'Your session is still running. Take a mindful break if needed.');
          logActivity('away_from_window', 0.72);
        }
      }, 7000);
    } else {
      hiddenSince = 0;
      logActivity('returned_to_window', 0.9);
    }
  });

  /* ── MutationObserver for progressive enhancement ── */
  new MutationObserver(() => {
    enhanceLibrary(); enhanceSyllabus(); enhanceAnimations();
    enhanceNoiseAndLimitations(); enhanceWarningSettings();
    enhanceFocus(); enhanceExports();
  }).observe(document.body, { childList: true, subtree: true });

  enhanceLibrary(); enhanceSyllabus(); enhanceAnimations();
  enhanceNoiseAndLimitations(); enhanceWarningSettings();
  enhanceFocus(); enhanceExports();
})();
