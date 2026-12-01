const $ = id => document.getElementById(id);
const questions = [
  'How would you describe yourself in conversations with other people?',
  'What matters most to you when making decisions or responding to others?',
  'What situations bring out a version of yourself you would like to understand better?'
];
const answers = ['', '', ''];
let questionIndex = 0;
let currentScreen = 'welcome';
let recorder = null;
let recordingKind = null;
let tick = null;
let startTime = 0;
let latestReport = null;
let activeSpeechButton = null;
let activeAudio = null;
let activeAudioUrl = null;
let speechRequest = 0;

function toast(message) {
  const el = $('toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 4300);
}
function screen(id) {
  stopSpeech();
  currentScreen = id;
  document.querySelectorAll('.screen').forEach(el => el.classList.toggle('active', el.id === id));
  const order = ['welcome', 'baseline', 'reflection', 'health', 'record', 'report'];
  const index = order.indexOf(id);
  document.querySelectorAll('.step').forEach((el, i) => {
    el.classList.toggle('active', i === index); el.classList.toggle('done', i < index);
  });
  document.querySelector('.app').scrollTo({top: 0, behavior: 'smooth'});
  window.scrollTo({top: 0, behavior: 'smooth'});
}
function resetSpeechButton(button) {
  if (!button) return;
  button.querySelector('.play-icon').textContent = '▶';
  button.querySelector('.play-label').textContent = button.id === 'play-baseline' ? 'Play reflection' : 'Play report';
  button.setAttribute('aria-label', button.querySelector('.play-label').textContent);
}
function stopSpeech() {
  speechRequest++;
  if (activeAudio) { activeAudio.pause(); activeAudio.src = ''; activeAudio = null; }
  if (activeAudioUrl) { URL.revokeObjectURL(activeAudioUrl); activeAudioUrl = null; }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  resetSpeechButton(activeSpeechButton); activeSpeechButton = null;
}
function speechLabel(button, icon, label) {
  button.querySelector('.play-icon').textContent = icon;
  button.querySelector('.play-label').textContent = label;
  button.setAttribute('aria-label', label === 'Pause' ? 'Pause playback' : label === 'Resume' ? 'Resume playback' : label);
}
function browserSpeech(button, content) {
  if (!('speechSynthesis' in window)) { resetSpeechButton(button); activeSpeechButton = null; toast('Speech playback is unavailable.'); return; }
  const utterance = new SpeechSynthesisUtterance(content);
  utterance.lang = 'en-GB'; utterance.rate = 0.94;
  utterance.onend = utterance.onerror = () => { if (activeSpeechButton === button) { resetSpeechButton(button); activeSpeechButton = null; } };
  activeSpeechButton = button;
  speechLabel(button, 'Ⅱ', 'Pause');
  window.speechSynthesis.speak(utterance);
}
async function playback(button, content) {
  if (activeSpeechButton === button && activeAudio) {
    if (activeAudio.paused) { await activeAudio.play(); speechLabel(button, 'Ⅱ', 'Pause'); }
    else { activeAudio.pause(); speechLabel(button, '▶', 'Resume'); }
    return;
  }
  if (activeSpeechButton === button && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
    if (window.speechSynthesis.paused) { window.speechSynthesis.resume(); speechLabel(button, 'Ⅱ', 'Pause'); }
    else { window.speechSynthesis.pause(); speechLabel(button, '▶', 'Resume'); }
    return;
  }
  stopSpeech();
  if (!content.trim()) { toast('There is nothing to play yet.'); return; }
  const request = speechRequest;
  activeSpeechButton = button;
  speechLabel(button, '…', 'Preparing voice…');
  try {
    const response = await fetch('/api/tts', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:content})});
    if (!response.ok) throw new Error('Kokoro unavailable');
    const audioBlob = await response.blob();
    if (request !== speechRequest) return;
    activeAudioUrl = URL.createObjectURL(audioBlob);
    activeAudio = new Audio(activeAudioUrl);
    activeAudio.onended = () => { if (activeSpeechButton === button) stopSpeech(); };
    activeAudio.onerror = () => { if (activeSpeechButton === button) stopSpeech(); };
    await activeAudio.play();
    speechLabel(button, 'Ⅱ', 'Pause');
  } catch (error) {
    if (request !== speechRequest) return;
    if (activeAudio) { activeAudio.pause(); activeAudio.src = ''; activeAudio = null; }
    if (activeAudioUrl) { URL.revokeObjectURL(activeAudioUrl); activeAudioUrl = null; }
    toast('Using the Mac voice while Kokoro is unavailable.');
    browserSpeech(button, content);
  }
}
function setBusy(button, busy, label) {
  if (busy) { button.dataset.original = button.innerHTML; button.textContent = label; }
  else if (button.dataset.original) button.innerHTML = button.dataset.original;
  button.disabled = busy;
}
async function post(path, data) {
  const response = await fetch('/api/' + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Something went wrong.');
  return result;
}
function showQuestion() {
  $('question-number').textContent = `QUESTION ${questionIndex + 1} OF 3`;
  $('question-text').textContent = questions[questionIndex];
  $('answer-text').value = answers[questionIndex];
  $('baseline-next').innerHTML = questionIndex === 2 ? 'Finish baseline <span>→</span>' : 'Continue <span>→</span>';
  $('recording-status').textContent = 'Ready to record';
  $('answer-state').textContent = answers[questionIndex] ? 'Saved locally in this session' : '';
}
function encodeWav(samples, sampleRate) {
  const size = samples.reduce((sum, chunk) => sum + chunk.length, 0);
  const buffer = new ArrayBuffer(44 + size * 2); const view = new DataView(buffer);
  const write = (offset, value) => { for (let i=0;i<value.length;i++) view.setUint8(offset+i, value.charCodeAt(i)); };
  write(0, 'RIFF'); view.setUint32(4, 36 + size*2, true); write(8, 'WAVE'); write(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate*2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, 'data'); view.setUint32(40, size*2, true);
  let offset = 44;
  for (const chunk of samples) for (const value of chunk) { const v = Math.max(-1, Math.min(1, value)); view.setInt16(offset, v < 0 ? v*0x8000 : v*0x7fff, true); offset += 2; }
  return new Blob([buffer], {type:'audio/wav'});
}
async function startRecording(kind) {
  const stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}, video:false});
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(4096, 1, 1);
  const silent = context.createGain(); silent.gain.value = 0;
  const chunks = [];
  processor.onaudioprocess = event => chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)));
  source.connect(processor); processor.connect(silent); silent.connect(context.destination);
  recorder = {stream, context, source, processor, silent, chunks}; recordingKind = kind;
  startTime = Date.now();
  const button = kind === 'baseline' ? $('record-answer') : $('record-session');
  button.classList.add('recording'); button.setAttribute('aria-label','Stop recording');
  if (kind === 'baseline') { $('recording-status').textContent = 'Recording · tap to stop'; $('record-hint').textContent = 'Speak naturally'; }
  else { $('session-status').textContent = 'Recording · tap to stop'; $('session-hint').textContent = 'Your microphone is active'; $('wave').classList.add('active'); tick = setInterval(() => { const sec = Math.floor((Date.now()-startTime)/1000); $('timer').textContent = `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`; }, 250); }
}
async function stopRecording() {
  const {stream, context, source, processor, silent, chunks} = recorder;
  source.disconnect(); processor.disconnect(); silent.disconnect(); stream.getTracks().forEach(track => track.stop());
  const sampleRate = context.sampleRate; await context.close();
  const kind = recordingKind; recorder = null; recordingKind = null; clearInterval(tick);
  const button = kind === 'baseline' ? $('record-answer') : $('record-session');
  button.classList.remove('recording'); button.setAttribute('aria-label','Start recording');
  $('wave').classList.remove('active');
  if (chunks.length < 2) { toast('Recording was too short. Please try again.'); return; }
  const blob = encodeWav(chunks, sampleRate);
  await transcribeBlob(blob, kind);
}
async function transcribeBlob(blob, kind) {
  const button = kind === 'baseline' ? $('record-answer') : $('record-session');
  const status = kind === 'baseline' ? $('recording-status') : $('session-status');
  button.disabled = true; status.textContent = 'Transcribing locally…';
  try {
    const base64 = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = reject; reader.readAsDataURL(blob); });
    const result = await post('transcribe', {wav_base64:base64});
    if (kind === 'baseline') { $('answer-text').value = result.transcript; $('answer-state').textContent = 'Please check and edit'; }
    else { $('session-transcript').value = result.transcript; $('transcript-box').classList.remove('hidden'); $('analyse').classList.remove('hidden'); }
    status.textContent = 'Transcription ready'; toast('Transcribed on this Mac. Please check the words.');
  } catch (error) { status.textContent = 'Transcription failed'; toast(error.message); }
  finally { button.disabled = false; }
}
function renderReport(report) {
  latestReport = report;
  $('report-summary').textContent = report.summary || 'Here are a few moments from your recording.';
  const list = $('insight-list'); list.replaceChildren();
  report.insights.forEach((insight, index) => {
    const card = document.createElement('article'); card.className = 'insight-card';
    const count = document.createElement('div'); count.className = 'insight-count'; count.textContent = `OBSERVATION ${String(index+1).padStart(2,'0')}`;
    const title = document.createElement('h2'); title.textContent = insight.observation;
    const quote = document.createElement('blockquote'); quote.textContent = `“${insight.quote}”`;
    const meaningLabel = document.createElement('h3'); meaningLabel.textContent = 'Possible meaning';
    const meaning = document.createElement('p'); meaning.textContent = insight.possible_meaning;
    const altLabel = document.createElement('h3'); altLabel.textContent = 'Another explanation';
    const alt = document.createElement('p'); alt.textContent = insight.alternative;
    const row = document.createElement('div'); row.className = 'feedback-row';
    ['Accurate','Not accurate','Unsure'].forEach(choice => { const button = document.createElement('button'); button.textContent = choice; button.onclick = async () => { try { await post('feedback',{id:insight.id,choice}); row.querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b===button)); toast('Feedback saved for this demo session.'); } catch(error) { toast(error.message); } }; row.append(button); });
    card.append(count,title,quote,meaningLabel,meaning,altLabel,alt,row); list.append(card);
  });
  $('sample-health-card').classList.toggle('hidden', !$('show-health').checked);
}

function reportSpeech() {
  if (!latestReport) return '';
  const parts = ['Your first reflection.', latestReport.summary];
  latestReport.insights.forEach((insight, index) => {
    parts.push(`Observation ${index + 1}. ${insight.observation}. Supporting moment: ${insight.quote}. Possible meaning: ${insight.possible_meaning}. Another explanation: ${insight.alternative}.`);
  });
  return parts.join(' ');
}

$('start').onclick = () => { showQuestion(); screen('baseline'); };
$('baseline-back').onclick = () => { answers[questionIndex] = $('answer-text').value.trim(); if(questionIndex){questionIndex--;showQuestion();}else screen('welcome'); };
$('baseline-next').onclick = async () => {
  answers[questionIndex] = $('answer-text').value.trim();
  if (!answers[questionIndex]) { toast('Please record or enter an answer first.'); return; }
  if (questionIndex < 2) { questionIndex++; showQuestion(); return; }
  setBusy($('baseline-next'), true, 'Creating your reflection…');
  try {
    const result = await post('baseline-reflection', {answers});
    $('baseline-reflection').value = result.reflection;
    screen('reflection');
  } catch (error) { toast(error.message); }
  finally { setBusy($('baseline-next'), false); }
};
$('reflection-next').onclick = () => { if (!$('baseline-reflection').value.trim()) { toast('Please keep or edit your reflection before continuing.'); return; } screen('health'); };
$('play-baseline').onclick = () => playback($('play-baseline'), $('baseline-reflection').value);
$('play-report').onclick = () => playback($('play-report'), reportSpeech());
$('health-next').onclick = () => screen('record');
$('record-answer').onclick = async () => { try { if(recorder) await stopRecording(); else await startRecording('baseline'); } catch(error){toast(error.message);} };
$('record-session').onclick = async () => { try { if(recorder) await stopRecording(); else await startRecording('session'); } catch(error){toast(error.message);} };
$('audio-file').onchange = async event => { const file = event.target.files[0]; if(file) { if(!file.name.toLowerCase().endsWith('.wav')) {toast('Please choose a WAV file.'); return;} await transcribeBlob(file,'session'); } };
$('analyse').onclick = async () => { const transcript = $('session-transcript').value.trim(); if(transcript.length<25){toast('Please record a little more speech first.');return;} setBusy($('analyse'),true,'Analysing locally…'); try { const report = await post('analyse',{transcript,baseline:$('baseline-reflection').value.trim()}); renderReport(report); screen('report'); } catch(error){toast(error.message);} finally {setBusy($('analyse'),false);} };
$('start-over').onclick = () => { $('session-transcript').value=''; $('transcript-box').classList.add('hidden'); $('analyse').classList.add('hidden'); $('timer').textContent='00:00'; $('session-status').textContent='Ready when you are'; screen('record'); };
fetch('/api/status').then(r=>r.json()).then(status=>{if(!status.whisper||!status.ollama)toast('Local AI setup is incomplete. Check the server terminal.');}).catch(()=>toast('Could not check local AI setup.'));
