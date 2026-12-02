const sampleAnswers = [
  'I listen carefully, but I sometimes agree before I have thought things through.',
  'I want to be helpful and fair to other people.',
  'I would like to understand why I say yes when I already feel busy.'
];
const sampleTranscript = 'In a meeting today, someone asked me to take on another project. I said I can take it on, though this week is quite full. Afterwards I wondered why I agreed so quickly. I wanted to help, but I also needed more time to think.';
let simulatedRecording = false;

post = async (path, data) => {
  await new Promise(resolve => setTimeout(resolve, 450));
  if (path === 'baseline-reflection') {
    return {reflection: `From what you have told me, you describe yourself this way: ‘${data.answers[0]}’ You also said: ‘${data.answers[1]}’ A situation you want to explore is: ‘${data.answers[2]}’ Does this capture your starting point?`};
  }
  if (path === 'analyse') {
    const transcript = data.transcript.trim();
    const sentence = transcript.split(/[.!?]/).map(part => part.trim()).find(part => /I said|I can take/i.test(part)) || transcript.slice(0, 100);
    return {summary: 'Here is one moment from your entry to reflect on.', insights: [{
      id: 'sample-1',
      observation: 'You described a moment you wanted to understand better.',
      quote: sentence,
      possible_meaning: 'This may be a useful moment to revisit what mattered to you at the time.',
      alternative: 'The circumstances may have shaped your response.'
    }]};
  }
  return {saved: true, choice: data.choice};
};

startRecording = async kind => {
  simulatedRecording = true;
  recorder = {};
  recordingKind = kind;
  const button = kind === 'baseline' ? $('record-answer') : $('record-session');
  button.classList.add('recording');
  button.setAttribute('aria-label', 'Stop simulated recording');
  if (kind === 'baseline') $('recording-status').textContent = 'Simulating recording · tap to stop';
  else {
    $('session-status').textContent = 'Simulating recording · tap to stop';
    $('wave').classList.add('active');
  }
};

stopRecording = async () => {
  const kind = recordingKind;
  simulatedRecording = false;
  recorder = null;
  recordingKind = null;
  const button = kind === 'baseline' ? $('record-answer') : $('record-session');
  button.classList.remove('recording');
  button.setAttribute('aria-label', 'Start simulated recording');
  if (kind === 'baseline') {
    $('answer-text').value = sampleAnswers[questionIndex];
    $('answer-state').textContent = 'Sample answer · edit freely';
    $('recording-status').textContent = 'Sample answer ready';
  } else {
    $('wave').classList.remove('active');
    $('session-transcript').value = sampleTranscript;
    $('transcript-box').classList.remove('hidden');
    $('analyse').classList.remove('hidden');
    $('session-status').textContent = 'Sample transcript ready';
  }
};

playback = (button, content) => {
  if (!('speechSynthesis' in window)) { toast('Voice playback is unavailable in this browser.'); return; }
  if (activeSpeechButton === button && window.speechSynthesis.speaking) {
    if (window.speechSynthesis.paused) { window.speechSynthesis.resume(); speechLabel(button, 'Ⅱ', 'Pause'); }
    else { window.speechSynthesis.pause(); speechLabel(button, '▶', 'Resume'); }
    return;
  }
  stopSpeech();
  browserSpeech(button, content);
};

function overallSpeech() {
  return [
    $('overall-summary').textContent,
    $('overall-theme').textContent,
    $('overall-quote').textContent,
    $('overall-trigger').textContent,
    $('overall-baseline').textContent,
    $('overall-question').textContent
  ].join(' ');
}

function showOverall() {
  const transcript = $('session-transcript').value.trim();
  const quote = latestReport.insights[0].quote;
  const baseline = answers[2] || 'You wanted to understand a situation in your conversations.';
  $('overall-summary').textContent = 'You described a conversation and reflected on your response afterwards.';
  $('overall-theme').textContent = 'Making space before responding';
  $('overall-quote').textContent = `“${quote}”`;
  $('overall-trigger').textContent = /asked|request|project/i.test(transcript)
    ? 'A request from someone else may be a moment worth exploring. What did you notice before answering?'
    : 'What was happening around this moment, and what did you need then?';
  $('overall-baseline').textContent = `During onboarding, you said: “${baseline}” This entry gives you one moment to compare with that starting view.`;
  $('overall-question').textContent = /agree|yes|take it on/i.test(transcript)
    ? 'What would have helped you pause before answering?'
    : 'What might you want to notice if a similar moment happens again?';
  screen('overall');
}

$('view-overall').onclick = showOverall;
$('overall-back').onclick = () => screen('report');
$('play-overall').onclick = () => playback($('play-overall'), overallSpeech());
document.querySelectorAll('.overall-feedback button').forEach(button => {
  button.onclick = () => {
    document.querySelectorAll('.overall-feedback button').forEach(item => item.classList.toggle('selected', item === button));
    toast('Your response is saved for this demo session.');
  };
});
