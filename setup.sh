#!/bin/sh
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$project_dir"

if [ ! -x /Applications/Ollama.app/Contents/Resources/ollama ]; then
  echo "Install Ollama from https://ollama.com/download/mac, then run this script again."
  exit 1
fi

python3 -m venv .setup-venv
.setup-venv/bin/python -m pip install --upgrade pip
.setup-venv/bin/python -m pip install uv cmake

export UV_PYTHON_INSTALL_DIR="$project_dir/python-runtime"
export UV_CACHE_DIR="$project_dir/.local/uv-cache"
.setup-venv/bin/uv python install 3.12
python_bin=$(find "$project_dir/python-runtime" -path '*/bin/python3.12' -print -quit)
if [ -z "$python_bin" ]; then
  echo "Python 3.12 installation failed."
  exit 1
fi
.setup-venv/bin/uv venv .venv-kokoro --python "$python_bin"
.setup-venv/bin/uv pip install --python .venv-kokoro/bin/python 'kokoro-onnx==0.6.1' soundfile

mkdir -p models .local
curl -fL --retry 3 -o models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx
curl -fL --retry 3 -o models/voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin
printf '%s  %s\n' \
  beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a models/kokoro-v1.0.onnx \
  bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d models/voices-v1.0.bin | shasum -a 256 -c -

if [ ! -d .local/whisper.cpp ]; then
  git clone --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp.git .local/whisper.cpp
fi
.setup-venv/bin/cmake -S .local/whisper.cpp -B .local/whisper-build -DCMAKE_BUILD_TYPE=Release -DGGML_METAL=ON
.setup-venv/bin/cmake --build .local/whisper-build --config Release -j 6 --target whisper-cli
if [ ! -f .local/whisper.cpp/models/ggml-base.en.bin ]; then
  (cd .local/whisper.cpp && sh ./models/download-ggml-model.sh base.en)
fi

ollama_bin=/Applications/Ollama.app/Contents/Resources/ollama
if ! "$ollama_bin" list >/dev/null 2>&1; then
  "$ollama_bin" serve >.local/ollama.log 2>&1 &
  sleep 3
fi
"$ollama_bin" pull qwen3:4b-instruct
echo "Setup complete. Run: sh start.sh"
