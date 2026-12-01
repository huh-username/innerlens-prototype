#!/bin/sh
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
whisper_source="$project_dir/.local/whisper.cpp"
whisper_build="$project_dir/.local/whisper-build"
ollama_bin=/Applications/Ollama.app/Contents/Resources/ollama

# Keep an existing local demo usable after updating its source checkout.
if [ ! -x "$whisper_build/bin/whisper-cli" ] && [ -x /tmp/innerlens-whisper-build2/bin/whisper-cli ]; then
  whisper_source=/tmp/innerlens-whisper-source
  whisper_build=/tmp/innerlens-whisper-build2
fi

if [ ! -x "$ollama_bin" ]; then
  echo "Ollama is missing. Install it from https://ollama.com/download/mac"
  exit 1
fi

if ! "$ollama_bin" list >/dev/null 2>&1; then
  "$ollama_bin" serve >/tmp/innerlens-ollama.log 2>&1 &
  sleep 3
fi

if ! "$ollama_bin" list | grep -q 'qwen3:4b-instruct'; then
  echo "Qwen3 4B Instruct is missing. Run: $ollama_bin pull qwen3:4b-instruct"
  exit 1
fi

if [ ! -x "$whisper_build/bin/whisper-cli" ] || [ ! -f "$whisper_source/models/ggml-base.en.bin" ]; then
  echo "Whisper is missing. Run: sh setup.sh"
  exit 1
fi

cd "$project_dir"
echo "Open http://127.0.0.1:8765/ in your browser"
export INNERLENS_WHISPER="$whisper_build/bin/whisper-cli"
export INNERLENS_WHISPER_MODEL="$whisper_source/models/ggml-base.en.bin"
if [ -x .venv-kokoro/bin/python ]; then
  PYTHONDONTWRITEBYTECODE=1 .venv-kokoro/bin/python server.py
else
  echo "Kokoro runtime is missing; browser speech will be used."
  PYTHONDONTWRITEBYTECODE=1 python3 server.py
fi
