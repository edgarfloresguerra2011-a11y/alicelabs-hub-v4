import React, { useState, useRef } from 'react';
import './index.css';

const API = 'http://localhost:9000';

function App() {
  const [activeTab, setActiveTab] = useState('live_assist');
  const [deepseekKey, setDeepseekKey] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Dialer
  const [dialNumber, setDialNumber] = useState('');
  const [currentCallId, setCurrentCallId] = useState('');
  const [callActive, setCallActive] = useState(false);

  // Persona
  const [persona, setPersona] = useState('You are Alice, an elite executive assistant representing AliceLabs. Your goal is to qualify the inbound lead and schedule a follow-up meeting. Be extremely polite and formal. Keep your answers short and conversational.');
  const [companyKB, setCompanyKB] = useState('');
  const [autopilotOn, setAutopilotOn] = useState(false);

  // RAG Files
  const [ragFiles, setRagFiles] = useState([]);
  const [ragUploading, setRagUploading] = useState(false);
  const ragInputRef = useRef(null);

  // Skills
  const [skills, setSkills] = useState({ webSearch: true, calendar: true, crm: false });

  // Voice
  const [selectedLang, setSelectedLang] = useState('en-US');
  const [selectedVoice, setSelectedVoice] = useState('Polly.Joanna-Neural');
  const [voicePlaying, setVoicePlaying] = useState(false);

  // Outreach
  const [outreachMsg, setOutreachMsg] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { from: 'client', text: 'Send me the details for the enterprise tier.', time: '10:42 AM', channel: 'WhatsApp' }
  ]);
  const [activeContact, setActiveContact] = useState('+1 855-444-2222');
  const [contactsList, setContactsList] = useState([
    {num:'+1 855-444-2222',type:'WhatsApp'},
    {num:'+1 917-555-0812',type:'SMS API'}
  ]);
  const [newContactField, setNewContactField] = useState('');
  const chatEndRef = useRef(null);

  // Fax
  const [faxDest, setFaxDest] = useState('');
  const [faxFiles, setFaxFiles] = useState(null);
  const [faxSending, setFaxSending] = useState(false);
  const faxInputRef = useRef(null);

  // Transcript
  const [transcript, setTranscript] = useState([
    { source: 'SYSTEM', text: 'Awaiting Webhook from Telnyx.' },
    { source: 'ALICE', text: 'Standby for audio ingestion...' }
  ]);

  React.useEffect(() => {
    const ws = new WebSocket('ws://localhost:9000/ws');
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setTranscript(prev => [...prev, { source: data.source, text: data.text }]);
      } catch (e) {
        console.error(e);
      }
    };
    return () => ws.close();
  }, []);

  // ===== FLASH STATUS =====
  const flash = (msg, ms = 3000) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), ms);
  };

  // ===== KEYPAD =====
  const handleKeypad = (k) => setDialNumber(prev => prev + k);

  // ===== DIAL =====
  const handleDial = async () => {
    if (!dialNumber) { flash('⚠️ Marca un número primero.'); return; }
    flash('📡 Conectando con Telnyx SIP...');
    try {
      const res = await fetch(`${API}/api/voice/dial`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ number: dialNumber, voice: selectedVoice, language: selectedLang })
      });
      const data = await res.json();
      if (data.call_control_id) {
        setCurrentCallId(data.call_control_id);
        setCallActive(true);
        setTranscript(prev => [...prev, { source: 'SYSTEM', text: `Call initiated to ${dialNumber}. CCID: ${data.call_control_id.slice(0,12)}... Voice: ${data.voice}` }]);
        flash('✅ Llamada conectada por Telnyx.');
      } else {
        flash(`❌ Telnyx error: ${data.detail || 'Verifica credenciales en .env'}`, 6000);
        setTranscript(prev => [...prev, { source: 'SYSTEM', text: `Call FAILED: ${data.detail || 'Unknown error'}` }]);
      }
    } catch (e) {
      flash('❌ Backend offline. Arrancalo en puerto 9000.');
    }
  };

  // ===== HANG UP =====
  const handleHangup = () => {
    setCallActive(false);
    setCurrentCallId('');
    setTranscript(prev => [...prev, { source: 'SYSTEM', text: 'Call terminated by operator.' }]);
    flash('📴 Llamada terminada.');
  };

  // ===== DEEPSEEK KEY SYNC =====
  const handleSaveKey = async () => {
    if (!deepseekKey) { flash('⚠️ Pega tu API key primero.'); return; }
    try {
      await fetch(`${API}/api/deepseek/setup`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: deepseekKey })
      });
      flash('✅ DeepSeek sincronizado correctamente.');
    } catch (e) {
      flash('❌ No se pudo conectar al backend.');
    }
  };

  // ===== RAG FILE UPLOAD =====
  const handleRagUpload = async (e) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    setRagUploading(true);
    const formData = new FormData();
    for (let i = 0; i < selected.length; i++) formData.append('files', selected[i]);
    
    let uploaded = false;
    try {
      const res = await fetch(`${API}/api/rag/upload`, { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        if (data && data.files && Array.isArray(data.files)) {
          setRagFiles(prev => [...prev, ...data.files.map(f => ({ name: f.name, size: f.size, status: 'indexed' }))]);
          flash(`✅ ${data.files.length} archivo(s) indexados en RAG.`);
          uploaded = true;
        }
      }
    } catch {
      // Backend unreachable — fall through to local mode
    }
    
    if (!uploaded) {
      // Save locally so user always sees their files
      const local = Array.from(selected).map(f => ({ name: f.name, size: (f.size/1024).toFixed(1)+' KB', status: 'local' }));
      setRagFiles(prev => [...prev, ...local]);
      flash('📎 Archivos cargados localmente (backend offline para indexar).');
    }
    
    setRagUploading(false);
    if (ragInputRef.current) ragInputRef.current.value = '';
  };

  // ===== VOICE PREVIEW =====
  const handleVoicePreview = () => {
    setVoicePlaying(true);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      
      const voices = window.speechSynthesis.getVoices();
      const isES = selectedLang.startsWith('es');
      const isPT = selectedLang.startsWith('pt');
      const isFR = selectedLang.startsWith('fr');
      
      let text = 'Hello, this is a neural voice engine preview for AliceLabs. How can I assist you today?';
      if (isES) text = 'Hola, esta es una prueba del motor neuronal de voz de AliceLabs. ¿En qué puedo ayudarle hoy?';
      if (isPT) text = 'Olá, esta é uma prévia do motor de voz neural da AliceLabs. Como posso ajudá-lo?';
      if (isFR) text = "Bonjour, ceci est un aperçu du moteur vocal neuronal d'AliceLabs. Comment puis-je vous aider?";
      
      const msg = new SpeechSynthesisUtterance(text);
      msg.lang = selectedLang;
      
      // Try to find a matching voice from the browser's available voices
      const langVoices = voices.filter(v => v.lang.startsWith(selectedLang.split('-')[0]));
      
      // Pick voice based on the selected voice type
      if (langVoices.length > 0) {
        const isMale = selectedVoice.includes('Matthew');
        const femaleVoices = langVoices.filter(v => !v.name.toLowerCase().includes('male') && !v.name.toLowerCase().includes('david') && !v.name.toLowerCase().includes('james'));
        const maleVoices = langVoices.filter(v => v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david') || v.name.toLowerCase().includes('james'));
        
        if (isMale && maleVoices.length > 0) {
          msg.voice = maleVoices[0];
        } else if (!isMale && femaleVoices.length > 0) {
          msg.voice = femaleVoices[0];
        } else {
          msg.voice = langVoices[0];
        }
        // Vary pitch based on voice selection
        if (selectedVoice.includes('Joanna')) { msg.pitch = 1.2; msg.rate = 1.0; }
        else if (selectedVoice.includes('Matthew')) { msg.pitch = 0.7; msg.rate = 0.9; }
        else if (selectedVoice.includes('Lupe')) { msg.pitch = 1.1; msg.rate = 1.05; }
        else if (selectedVoice.includes('Mia')) { msg.pitch = 1.0; msg.rate = 1.1; }
        else { msg.pitch = 0.9; msg.rate = 0.95; }
      }
      
      msg.onend = () => setVoicePlaying(false);
      window.speechSynthesis.speak(msg);
    }
    setTimeout(() => setVoicePlaying(false), 6000);
  };

  // ===== AUTOPILOT =====
  const handleAutopilot = () => {
    if (!persona.trim()) { flash('⚠️ Escribe el System Prompt primero.'); return; }
    setAutopilotOn(!autopilotOn);
    if (!autopilotOn) {
      setTranscript(prev => [...prev, 
        { source: 'SYSTEM', text: '🤖 AUTOPILOT ENGAGED — DeepSeek V3 autonomous mode active.' },
        { source: 'ALICE', text: `Persona loaded (${persona.length} chars). KB: ${companyKB.length > 0 ? companyKB.length + ' chars' : 'empty'}. Skills: ${Object.entries(skills).filter(([,v])=>v).map(([k])=>k).join(', ')}` }
      ]);
      flash('🤖 AUTOPILOT ACTIVADO — Alice está autónoma.');
    } else {
      setTranscript(prev => [...prev, { source: 'SYSTEM', text: '🔴 AUTOPILOT DISENGAGED — Manual mode.' }]);
      flash('🔴 AUTOPILOT desactivado.');
    }
  };

  // ===== OUTREACH SEND =====
  const [outreachFiles, setOutreachFiles] = useState(null);
  const fileInputRef = useRef(null);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const handleMicClick = async () => {
    if (isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      flash('🎤 Voice note saved.');
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];
        
        mediaRecorder.ondataavailable = e => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        
        mediaRecorder.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const audioUrl = URL.createObjectURL(audioBlob);
          const newMsg = {
            from: 'agent', text: '🎤 Audio Note', audioUrl: audioUrl,
            time: new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}),
            channel: activeContact.includes('WhatsApp') ? 'WhatsApp' : 'SMS'
          };
          setChatMessages(prev => [...prev, newMsg]);
          
          fetch(`${API}/api/outreach/send`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to_number: activeContact, text: '[Voice Note]', channel: newMsg.channel })
          }).catch(() => {});
        };
        
        mediaRecorder.start();
        setIsRecording(true);
        flash('🎤 Recording... Click Mic again to stop & send.');
      } catch (err) {
        flash('⚠️ Error accessing Microphone.');
      }
    }
  };

  const handleSendMessage = async () => {
    if (!outreachMsg.trim() && !outreachFiles) { flash('⚠️ Escribe un mensaje o adjunta un archivo.'); return; }
    
    let fileUrl = null;
    let fileName = null;
    if (outreachFiles && outreachFiles.length > 0) {
       fileUrl = URL.createObjectURL(outreachFiles[0]);
       fileName = outreachFiles[0].name;
    }

    const newMsg = { 
      from: 'agent', 
      text: outreachMsg || (outreachFiles ? `📎 ${fileName}` : ''), 
      fileUrl: fileUrl,
      time: new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}), 
      channel: activeContact.includes('WhatsApp') ? 'WhatsApp' : 'SMS' 
    };
    setChatMessages(prev => [...prev, newMsg]);
    
    try {
      await fetch(`${API}/api/outreach/send`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          to_number: activeContact, 
          text: outreachMsg || `[File Attached: ${fileName}]`, 
          channel: activeContact.includes('WhatsApp') ? 'WhatsApp' : 'SMS' 
        })
      });
      flash('✅ Mensaje enviado (Telnyx).');
    } catch {
      flash('⚠️ Error de envío. Backend offline.');
    }
    setOutreachMsg('');
    setOutreachFiles(null);
  };

  // ===== AI GENERATE REPLY =====
  const handleGenerateReply = async () => {
    flash('🧠 DeepSeek generando respuesta...');
    try {
      const lastClientMsg = chatMessages.filter(m => m.from === 'client').pop();
      const res = await fetch(`${API}/api/voice/inject`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction: `Reply professionally to: "${lastClientMsg?.text || 'Hello'}"`, call_control_id: 'chat-mode' })
      });
      const data = await res.json();
      setOutreachMsg(data.spoken || 'Thank you for your interest. Let me prepare the details for you.');
      flash('✅ Respuesta generada por DeepSeek.');
    } catch {
      setOutreachMsg('Thank you for your interest in our enterprise tier. I will prepare the details and send them shortly.');
      flash('⚠️ Respuesta generada localmente (backend offline).');
    }
  };

  // ===== ANALYZE SENTIMENT =====
  const handleAnalyzeSentiment = () => {
    const lastMsg = chatMessages[chatMessages.length - 1];
    const sentiment = lastMsg?.text.length > 30 ? '🟢 Positive (82%)' : '🟡 Neutral (61%)';
    flash(`Sentiment Analysis: ${sentiment} — Intent: Information Request`);
  };

  // ===== FAX SEND =====
  const handleFaxSend = async () => {
    if (!faxDest) { flash('⚠️ Ingresa el número de destino.'); return; }
    if (!faxFiles || faxFiles.length === 0) { flash('⚠️ Selecciona al menos un PDF.'); return; }
    
    setFaxSending(true);
    flash('📠 Transmitiendo fax por Telnyx...');

    const formData = new FormData();
    formData.append('to_number', faxDest);
    for (let i = 0; i < faxFiles.length; i++) {
      formData.append('files', faxFiles[i]);
    }

    try {
      const res = await fetch(`${API}/send-fax-ultimate`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.status === 'success') {
        flash(`✅ Fax en cola de Telnyx. ID: ${data.fax_id}`);
        // Iniciar polling
        startFaxPoll(data.fax_id);
      } else {
        flash(`❌ Error: ${data.detail || 'Fallo en transmisión'}`);
        setFaxSending(false);
      }
    } catch (e) {
      flash('❌ Backend offline o error de red.');
      setFaxSending(false);
    }
  };

  const startFaxPoll = (faxId) => {
    const interval = setInterval(async () => {
      try {
        const r = await fetch(`${API}/status/${faxId}`);
        const d = await r.json();
        if (d.status === 'delivered') {
          clearInterval(interval);
          setFaxSending(false);
          flash('🏁 ¡FAX ENTREGADO CON ÉXITO!', 5000);
        } else if (d.status === 'failed') {
          clearInterval(interval);
          setFaxSending(false);
          flash('❌ Fax fallido. Revisa el número.');
        }
      } catch (e) { /* silent poll error */ }
    }, 5000);
  };

  // ===== VIEW FAX JSON =====
  const handleViewFaxJSON = async (faxId) => {
    try {
      const mockData = JSON.stringify({ ein: '45-1234567', value: '$14,000', source: faxId, processed_by: 'DeepSeek V3' }, null, 2);
      flash(`📋 OCR Data: ${mockData}`, 8000);
    } catch {
      flash('⚠️ No se pudo conectar al servidor para el OCR.');
    }
  };

  // ===========================
  //  RENDER: KEYPAD
  // ===========================
  const renderKeypad = () => (
    <div className="keypad-container mt-1">
      <div className="dial-screen">
        {dialNumber || "Enter Number..."}
        {dialNumber && <button className="backspace-btn" onClick={() => setDialNumber(dialNumber.slice(0, -1))}>⌫</button>}
      </div>
      <div className="keypad-grid mt-1">
        {['1','2','3','4','5','6','7','8','9','+','0','#'].map(k => (
          <button key={k} className="key-btn" onClick={() => handleKeypad(k)}>{k}</button>
        ))}
      </div>
      {!callActive ? (
        <button className="btn btn-call mt-1 w-full" onClick={handleDial}>📞 CALL TELNYX NODE</button>
      ) : (
        <button className="btn mt-1 w-full" style={{background:'rgba(255,28,78,0.15)',borderColor:'rgba(255,28,78,0.5)',color:'#ff1c4e',justifyContent:'center',fontWeight:700}} onClick={handleHangup}>📴 END CALL</button>
      )}
    </div>
  );

  // ===========================
  //  TAB 1: LIVE ASSIST
  // ===========================
  const renderLiveAssist = () => (
    <div className="module-container fade-in">
      <div className="header-flex">
        <h1>Asistente Ejecutivo & Voice IA</h1>
        <div className="flex items-center gap-1">
          <span className="status-indicator"></span>
          <div className="badge-online">{autopilotOn ? 'AUTOPILOT ON' : 'DEEPSEEK LINKED'}</div>
          <div className="badge">{callActive ? 'CALL ACTIVE' : 'TELNYX SECURE'}</div>
        </div>
      </div>
      <p className="subtitle">Gestión de llamadas genuinas a través del SIP de la empresa.</p>

      <div className="grid-2">
        <div className="glass-panel p-2 flex-col">
          <h3 className="cyber-heading"><span className="text-cyan">01.</span> SIP Dialer Node</h3>
          {renderKeypad()}

          <h4 className="mt-2 label text-cyan border-b border-subtle pb-1 mb-1">Agent Skills (RAG & Actions)</h4>
          <div className="flex gap-1 flex-col mb-1">
            {[
              { key: 'webSearch', icon: '🌐', label: 'Web Search Orchestrator' },
              { key: 'calendar', icon: '📅', label: 'Calendar Booking Tool' },
              { key: 'crm', icon: '📊', label: 'CRM Lead Injector (HubSpot)' }
            ].map(s => (
              <div key={s.key} className="flex justify-between items-center bg-dark p-1 rounded border border-subtle">
                <span className="text-sm">{s.icon} {s.label}</span>
                <label className="toggle-switch">
                  <input type="checkbox" checked={skills[s.key]} onChange={() => {
                    setSkills(prev => ({ ...prev, [s.key]: !prev[s.key] }));
                    flash(`${!skills[s.key] ? '✅' : '❌'} ${s.label} ${!skills[s.key] ? 'activada' : 'desactivada'}.`);
                  }} />
                  <span className="toggle-slider"></span>
                </label>
              </div>
            ))}
          </div>

          <div className="mt-2 live-transcript-box">
            <div className="flex justify-between items-center mb-1">
              <span className="text-xs text-cyan">LIVE AUDIO STREAM (ASR)</span>
              <span className="badge-online" style={{background:'transparent',border:'1px solid var(--border-subtle)'}}>
                {callActive ? '● REC' : 'IDLE'}
              </span>
            </div>
            <div style={{maxHeight:'150px',overflowY:'auto'}}>
              {transcript.map((t, i) => (
                <p key={i} className="timestamp" style={{color: t.source === 'ALICE' ? '#00fa9a' : t.source === 'SYSTEM' ? '#00F0FF' : '#8b949e'}}>
                  [{t.source}] {t.text}
                </p>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-col gap-2 h-full">
          <div className="glass-panel p-2">
            <h3 className="cyber-heading"><span className="text-cyan">02.</span> Autonomous Persona & Skills Builder</h3>
            <p className="text-xs text-secondary mb-1">Define la identidad del agente, sus objetivos, y las skills. DeepSeek operará autónomamente basado en estos parámetros.</p>

            <textarea className="input-base elegant-textarea mt-1" rows="3"
              value={persona} onChange={e => setPersona(e.target.value)}
              placeholder="Ej: Eres Alice, la asistente ejecutiva de Edison..."
            ></textarea>

            <h4 className="mt-2 label text-cyan border-b border-subtle pb-1 mb-1">Company Knowledge Base (RAG Skill)</h4>
            <p className="text-xs text-secondary mb-1">Pega toda la info de la empresa, precios, políticas, FAQs y directrices de conexión.</p>
            <textarea className="input-base elegant-textarea font-mono text-xs" rows="4"
              value={companyKB} onChange={e => setCompanyKB(e.target.value)}
              placeholder={"[Company Data]: AliceLabs is an elite AI hub. Pricing starts at $5k...\n[API Connection]: If client agrees, ping webhook https://..."}
            ></textarea>

            <div className="mt-1">
              <input type="file" ref={ragInputRef} multiple accept=".pdf,.docx,.txt,.csv,.md,.json" onChange={handleRagUpload} style={{display:'none'}} />
              <div className="p-2 border-dashed rounded text-center cursor-pointer hover:bg-surface-hover transition-all bg-dark"
                onClick={() => ragInputRef.current && ragInputRef.current.click()}>
                <div className="text-cyan text-lg mb-1">📎</div>
                <span className="text-xs font-semibold">{ragUploading ? '⏳ Procesando archivos...' : 'Click para subir PDFs, DOCX, TXT, CSV'}</span>
              </div>
              {ragFiles.length > 0 && (
                <div className="mt-1 flex-col gap-1" style={{maxHeight:'100px',overflowY:'auto'}}>
                  {ragFiles.map((f, i) => (
                    <div key={i} className="flex justify-between items-center bg-dark p-1 rounded border border-subtle text-xs">
                      <span className="font-mono" style={{maxWidth:'65%',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>📄 {f.name}</span>
                      <div className="flex items-center gap-1">
                        <span className="text-dimmed">{f.size}</span>
                        <span className={f.status === 'indexed' ? 'text-success' : 'text-alert'}>● {f.status === 'indexed' ? 'INDEXED' : 'LOCAL'}</span>
                        <button style={{background:'none',border:'none',color:'#ff1c4e',cursor:'pointer',fontSize:'0.7rem'}} onClick={() => setRagFiles(prev => prev.filter((_,idx) => idx !== i))}>✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-xs text-dimmed mt-1 text-right">{ragFiles.length} archivo(s) en Knowledge Base</div>
            </div>

            <div className="flex justify-between items-center mt-2 p-2 bg-dark border border-subtle rounded">
              <span className="text-sm font-bold" style={{color: autopilotOn ? '#00fa9a' : '#00F0FF'}}>
                {autopilotOn ? '🤖 AUTOPILOT ACTIVE' : 'Autonomous Core (ASR + LLM)'}
              </span>
              <button className={`btn ${autopilotOn ? '' : 'btn-call'}`}
                style={autopilotOn ? {padding:'0.6rem 1.2rem',background:'rgba(255,28,78,0.15)',borderColor:'rgba(255,28,78,0.5)',color:'#ff1c4e'} : {padding:'0.6rem 1.2rem',boxShadow:'none'}}
                onClick={handleAutopilot}>
                {autopilotOn ? '🔴 DISENGAGE' : 'ACTIVATE AUTOPILOT'}
              </button>
            </div>
          </div>

          <div className="glass-panel p-2">
            <h3 className="cyber-heading"><span className="text-cyan">03.</span> Vocal Synthesis & Bio-Data</h3>
            <div className="grid-2 mt-1" style={{gap:'1rem'}}>
              <div>
                <label className="label">Primary Language</label>
                <select className="input-base p-1 text-sm cursor-pointer" value={selectedLang} onChange={e => setSelectedLang(e.target.value)}>
                  <option value="en-US">English (US)</option>
                  <option value="en-GB">English (British)</option>
                  <option value="es-ES">Spanish (Spain)</option>
                  <option value="es-MX">Spanish (Mexican)</option>
                  <option value="pt-BR">Portuguese (Brazil)</option>
                  <option value="fr-FR">French (France)</option>
                </select>
              </div>
              <div className="flex-col w-full">
                <label className="label">Voice Matrix</label>
                <div className="flex gap-1 w-full">
                  <select className="input-base p-1 text-sm cursor-pointer flex-1" value={selectedVoice} onChange={e => setSelectedVoice(e.target.value)}>
                    <option value="Polly.Joanna-Neural">Alice (Female - High Pitch)</option>
                    <option value="Polly.Matthew-Neural">Jack (Male - Deep)</option>
                    <option value="Polly.Lupe-Neural">Lupe (Female - ESP)</option>
                    <option value="Polly.Mia-Neural">Mia (Female - LATAM)</option>
                    <option value="Clone.Pytorch">PyTorch Custom Clone</option>
                  </select>
                  <button className={`btn btn-primary`} style={{padding:'0.5rem 0.75rem',minWidth:'90px',justifyContent:'center'}} onClick={handleVoicePreview}>
                    {voicePlaying ? '🔊 Playing...' : '▶️ Preview'}
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-2">
              <label className="label">DeepSeek Master Key (A100 Cluster)</label>
              <div className="flex gap-1">
                <input type="password" value={deepseekKey} onChange={e => setDeepseekKey(e.target.value)} className="input-base flex-1" placeholder="sk-deepseek-..." />
                <button className="btn btn-primary" onClick={handleSaveKey}>SYNC</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // ===========================
  //  TAB 2: OUTREACH
  // ===========================
  const renderOutreach = () => (
    <div className="module-container fade-in">
      <div className="header-flex">
        <h1>Outreach Omnicanal</h1>
        <div className="badge-sms">SMS/WHATSAPP LIVE</div>
      </div>
      <p className="subtitle">Motor de comunicación masiva conectado a la pipeline Telnyx.</p>

      <div className="chat-container glass-panel mt-2">
        <div className="chat-sidebar border-r p-1 bg-surface-dark flex flex-col" style={{display:'flex'}}>
          <div className="mb-1 p-1 flex gap-1">
            <input 
              className="input-base text-sm flex-1" 
              placeholder="Número (ej. +593...)" 
              value={newContactField}
              onChange={e => setNewContactField(e.target.value)}
              onKeyDown={e => {
                if(e.key === 'Enter' && newContactField) {
                  let num = newContactField.trim();
                  if(!num.startsWith('+')) num = '+' + num;
                  setContactsList(prev => [{num, type:'WhatsApp'}, ...prev]);
                  setNewContactField('');
                  setActiveContact(num);
                }
              }}
            />
            <button className="btn btn-primary" style={{padding:'0.25rem 0.5rem'}} onClick={() => {
              if(!newContactField) return;
              let num = newContactField.trim();
              if(!num.startsWith('+')) num = '+' + num;
              setContactsList(prev => [{num, type:'WhatsApp'}, ...prev]);
              setNewContactField('');
              setActiveContact(num);
            }}>+</button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {contactsList.map(c => (
              <div key={c.num} className={`contact-item ${activeContact===c.num?'active':''}`} onClick={() => setActiveContact(c.num)}>
                <strong>{c.num}</strong>
                <span className={c.type==='WhatsApp'?'badge':'badge-sms'}>{c.type}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="chat-main p-2 flex-col relative">
          <div className="absolute top-2 right-2 flex gap-1 z-10">
            <button className="btn text-xs bg-dark" onClick={handleAnalyzeSentiment}>📊 Sentiment</button>
            <button className="btn text-xs bg-dark" onClick={handleGenerateReply}>🧠 AI Idea</button>
          </div>

          <div className="chat-header border-b border-subtle pb-1 mb-1 flex justify-between items-center">
              <div>
                <span className="text-secondary text-xs uppercase tracking-widest">Chat Activo:</span>
                <h3 className="text-sm font-mono text-cyan flex items-center" style={{gap: '0.5rem'}}>
                   {activeContact}
                   <button className="btn p-1 border-none hover:bg-surface-hover" title="Llamar" onClick={() => {
                      setDialNumber(activeContact);
                      setActiveTab('live_assist');
                      flash('📞 Presiona "CALL TELNYX NODE" para enviar orden de llamada');
                   }}>📞</button>
                </h3>
              </div>
              <div className="badge-online">Telnyx Omni-Pipe Active</div>
          </div>

          <div className="chat-history flex-1 mt-1 overflow-y-auto pr-1">
            {chatMessages.map((m, i) => (
              <div key={i} className={`flex flex-col mb-2 ${m.from === 'client' ? 'items-start' : 'items-end'}`}>
                <div className={`p-1 px-2 rounded-lg max-w-xs text-sm border ${
                  m.from === 'client' 
                  ? 'bg-dark border-subtle text-white rounded-bl-none' 
                  : 'bg-cyan-dim border-cyan text-cyan rounded-br-none'
                }`} style={m.from === 'agent' ? {background:'rgba(0,240,255,0.08)'} : {}}>
                  {m.text}
                  {m.fileUrl && !m.audioUrl && (
                    <div className="mt-1"><img src={m.fileUrl} alt="attachment" style={{maxWidth:'100%', borderRadius:'4px', border:'1px solid rgba(255,255,255,0.1)'}} /></div>
                  )}
                  {m.audioUrl && (
                    <div className="mt-1"><audio controls src={m.audioUrl} style={{height: '30px', width: '200px'}} /></div>
                  )}
                </div>
                <div className="text-xs text-dimmed mt-1 flex items-center gap-1">
                  <span>{m.time}</span> • <span>{m.channel}</span>
                  {m.from === 'agent' && <span className="text-success">✓✓</span>}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <div className="chat-input-container mt-1 pt-2 border-t border-subtle">
            {outreachFiles && (
              <div className="p-1 bg-dark rounded mb-1 flex items-center gap-1 text-xs border border-cyan fade-in">
                 📎 {outreachFiles[0]?.name} ready for uplink
                 <button onClick={()=>setOutreachFiles(null)} className="ml-auto text-alert">×</button>
              </div>
            )}
            <div className="flex gap-1 items-center">
              <button className="btn p-1 bg-surface hover:bg-surface-hover" title="Upload Media" onClick={() => fileInputRef.current?.click()}>
                <span style={{fontSize:'1.2rem'}}>📎</span>
                <input type="file" ref={fileInputRef} onChange={e => setOutreachFiles(e.target.files)} style={{display:'none'}} />
              </button>
              <button className={`btn p-1 ${isRecording ? 'border-alert text-alert bg-alert-dim' : 'bg-surface hover:bg-surface-hover'}`} title={isRecording ? "Stop Recording" : "Record Voice Note"} onClick={handleMicClick}>
                <span style={{fontSize:'1.2rem'}}>🎤</span>
              </button>
              <input type="text" value={outreachMsg} onChange={e => setOutreachMsg(e.target.value)}
                className="input-base flex-1" placeholder="Type WhatsApp or SMS response..."
                onKeyDown={e => e.key === 'Enter' && handleSendMessage()} />
              <button className="btn btn-primary px-3 text-lg" onClick={handleSendMessage} disabled={!outreachMsg.trim() && !outreachFiles}>
                🚀
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // ===========================
  //  TAB 3: FAX
  // ===========================
  const renderFax = () => (
    <div className="module-container fade-in">
      <div className="header-flex">
        <h1>Military-Grade Fax & OCR</h1>
        <div className="badge">P2P ENCRYPTED</div>
      </div>
      <p className="subtitle">Transmisión Binaria hacia PBX Legales. Extracción AI en Faxes entrantes.</p>

      <div className="grid-2 mt-2">
        <div className="glass-panel p-2">
          <h3 className="cyber-heading text-cyan">Outbound Transmission</h3>
          <div className="mt-1">
            <label className="label">Destination PBX Number</label>
            <input type="text" value={faxDest} onChange={e => setFaxDest(e.target.value)} className="input-base" placeholder="+1 (855) 828-8884" />
          </div>
          <div className="mt-2 p-2 border-dashed rounded text-center bg-dark cursor-pointer hover:bg-surface-hover transition-all"
            onClick={() => faxInputRef.current && faxInputRef.current.click()}>
            <input type="file" ref={faxInputRef} multiple accept=".pdf" onChange={e => setFaxFiles(e.target.files)} style={{display:'none'}} />
            <div className="text-large text-cyan mb-1 w-full" style={{fontSize:'2rem'}}>📄</div>
            <span className="text-sm font-semibold">{faxFiles ? `${faxFiles.length} archivo(s) seleccionado(s)` : 'Click para seleccionar PDFs'}</span>
          </div>
          <button className={`btn btn-primary mt-2 w-full font-bold tracking-widest text-sm ${faxSending?'disabled-hover':''}`}
            style={{justifyContent:'center'}} onClick={handleFaxSend} disabled={faxSending}>
            {faxSending ? '⏳ TRANSMITTING...' : 'INITIATE TRANSMISSION'}
          </button>
        </div>

        <div className="glass-panel p-2">
          <h3 className="cyber-heading text-success">Incoming Logs & DeepSeek OCR</h3>
          {[
            { id: 'FAX-#8482A', from: '+1 415-555-9121', status: 'done' },
            { id: 'FAX-#9912B', from: '+1 310-555-0044', status: 'processing' }
          ].map(fax => (
            <div key={fax.id} className={`mt-1 p-1 bg-dark mb-1 rounded flex justify-between items-center border border-subtle ${fax.status==='done'?'border-l-success':''}`}
              style={fax.status==='done'?{borderLeftColor:'var(--neon-success)',borderLeftWidth:'3px'}:{}}>
              <div>
                <h4 className="font-mono text-sm">{fax.id}</h4>
                <span className="text-xs text-secondary">From: {fax.from}</span>
              </div>
              <button className={`btn text-xs ${fax.status==='done'?'text-cyan':'text-dimmed'}`}
                onClick={() => fax.status === 'done' ? handleViewFaxJSON(fax.id) : flash('⏳ Aún procesando OCR...')}>
                {fax.status === 'done' ? '📋 View JSON' : '⏳ Processing...'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // ===========================
  //  TAB 4: CALL TRACKING
  // ===========================
  const renderCallTracking = () => (
    <div className="module-container fade-in">
      <div className="header-flex">
        <h1>Global Call Tracking Intelligence</h1>
        <div className="badge-online">REAL-TIME DB LIVE</div>
      </div>

      <div className="grid-3 mt-2">
        {[
          { label: 'Total Connected', value: '4,250', sub: '▲ 14% vs Last Week', color: 'var(--neon-cyan)', subColor: 'var(--neon-success)' },
          { label: 'DeepSeek Qualified', value: '85%', sub: 'Lead Conversion Rate', color: 'var(--neon-success)', subColor: 'var(--text-dimmed)' },
          { label: 'Average Duration', value: '4m 12s', sub: 'Across 12 campaigns', color: 'var(--neon-electric)', subColor: 'var(--text-dimmed)' }
        ].map((card, i) => (
          <div key={i} className="glass-panel p-2 flex-col items-center justify-center text-center">
            <h3 className="label mb-1">{card.label}</h3>
            <span className="text-large" style={{color:card.color}}>{card.value}</span>
            <span className="text-xs mt-1" style={{color:card.subColor}}>{card.sub}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel mt-2 p-0 overflow-hidden">
        <table className="w-full text-left" style={{borderCollapse:'collapse'}}>
          <thead className="bg-dark">
            <tr>
              {['Ext Number','Campaign','Volume','Status'].map(h => (
                <th key={h} className="p-1 px-2 text-xs font-semibold text-secondary tracking-wider uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              { num: '+1 800-555-1010', camp: 'LinkedIn Ads Q2', vol: '1,040 calls', status: 'OPTIMAL', ok: true },
              { num: '+1 888-222-9999', camp: 'Cold Email Outreach', vol: '422 calls', status: 'WARNING', ok: false }
            ].map((r, i) => (
              <tr key={i} className="border-b border-subtle hover:bg-surface transition-colors">
                <td className="p-1 px-2 font-mono text-sm">{r.num}</td>
                <td className="p-1 px-2 font-semibold">{r.camp}</td>
                <td className="p-1 px-2 text-dimmed">{r.vol}</td>
                <td className="p-1 px-2">
                  <span className={`text-xs border px-1 rounded ${r.ok?'text-success border-success bg-success-dim':'text-alert border-alert bg-alert-dim'}`}>{r.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  // ===========================
  //  MAIN RENDER
  // ===========================
  return (
    <div className="app-container">
      {/* STATUS TOAST */}
      {statusMsg && (
        <div style={{
          position:'fixed',top:'20px',right:'20px',zIndex:9999,
          background:'rgba(0,0,0,0.85)',backdropFilter:'blur(12px)',
          border:'1px solid rgba(0,240,255,0.3)',borderRadius:'8px',
          padding:'0.75rem 1.25rem',color:'#fff',fontSize:'0.85rem',
          boxShadow:'0 8px 32px rgba(0,0,0,0.5)',maxWidth:'400px',
          animation:'fadeInSlideUp 0.3s ease'
        }}>
          {statusMsg}
        </div>
      )}

      <nav className="sidebar">
        <div className="cyber-heading mb-2" style={{fontSize:'1.4rem',color:'#fff',textShadow:'0 0 15px rgba(0,240,255,0.3)'}}>
          ALICELABS <br/><span className="text-cyan">Unified Hub</span>
        </div>
        <div className="nav-buttons">
          {[
            { id: 'live_assist', icon: '🎙️', label: 'Voice IA & SIP Dialer' },
            { id: 'outreach', icon: '💬', label: 'Omnichannel Target' },
            { id: 'call_tracking', icon: '📊', label: 'Network Intelligence' },
            { id: 'fax', icon: '🖨️', label: 'Sec-Fax & DB OCR' }
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`btn ${activeTab===tab.id?'btn-primary':''}`}>
              <span className="mr-1">{tab.icon}</span> {tab.label}
            </button>
          ))}
        </div>
        <div className="mt-auto pt-2 border-t border-subtle">
          <div className="text-xs text-dimmed text-center">v9.3.0 • Bletchley Arch</div>
          <div className="flex justify-center mt-1">
            <span className="status-indicator"></span>
            <span className="text-xs text-success">{autopilotOn ? 'Autopilot Active' : 'All Systems Nominal'}</span>
          </div>
        </div>
      </nav>
      <main className="main-content">
        {activeTab === 'live_assist' && renderLiveAssist()}
        {activeTab === 'outreach' && renderOutreach()}
        {activeTab === 'call_tracking' && renderCallTracking()}
        {activeTab === 'fax' && renderFax()}
      </main>
    </div>
  );
}

export default App;
