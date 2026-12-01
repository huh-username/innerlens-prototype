# InnerLens local prototype

An interactive, Mac-local prototype: three onboarding answers → editable initial reflection → optional sample Health preview → real recording or WAV import → editable transcript → quote-grounded report and feedback. The AI runs on the Mac. There is no account or API key.

## Requirements

- macOS on Apple Silicon, Command Line Tools, Python 3 and Git
- [Ollama for Mac](https://ollama.com/download/mac)
- Several gigabytes of free disk space for the downloaded models and build tools

## First run

```sh
sh setup.sh
sh start.sh
```

Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/) and keep the Terminal window open while presenting. Setup downloads Qwen3 4B through Ollama, whisper.cpp with its English transcription model, and Kokoro ONNX with the British English `bf_emma` voice. Downloaded models, virtual environments, and build outputs stay local and are excluded from Git.

Kokoro speaks the initial reflection and final report. If it is unavailable, the browser's system voice is used. The prototype does not identify multiple speakers. Use a short, permissioned recording in a quiet room for a reliable demo.

Apple Health values are illustrative. The app does not access HealthKit or send those values to the analysis model. Raw audio is held temporarily for transcription; answers, transcripts and feedback are not persisted across server restarts.

The companion [presentation](https://github.com/huh-username/innerlens-presentation) explains the idea in seven short chapters.
