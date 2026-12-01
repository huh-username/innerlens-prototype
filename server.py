"""Local InnerLens demo server. No accounts or cloud endpoints."""

from __future__ import annotations

import base64
import io
import json
import os
import re
import subprocess
import tempfile
import urllib.error
import urllib.request
from threading import Lock
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parent
WHISPER = Path(os.environ.get("INNERLENS_WHISPER", "/tmp/innerlens-whisper-build2/bin/whisper-cli"))
WHISPER_MODEL = Path(os.environ.get("INNERLENS_WHISPER_MODEL", "/tmp/innerlens-whisper-source/models/ggml-base.en.bin"))
OLLAMA_URL = "http://127.0.0.1:11434/api"
OLLAMA_MODEL = "qwen3:4b-instruct"
MAX_BODY = 40 * 1024 * 1024
feedback: dict[str, str] = {}
KOKORO_MODEL = ROOT / "models/kokoro-v1.0.onnx"
KOKORO_VOICES = ROOT / "models/voices-v1.0.bin"
kokoro_lock = Lock()
kokoro_engine = None


def synthesize(text: str) -> bytes:
    global kokoro_engine
    text = text.strip()
    if not text or len(text) > 6000:
        raise ValueError("Playback text must be between 1 and 6,000 characters.")
    if not KOKORO_MODEL.is_file() or not KOKORO_VOICES.is_file():
        raise RuntimeError("Kokoro model files are missing.")
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro

    # The model has a short input limit. Keep natural sentence breaks where possible.
    sentences = re.split(r"(?<=[.!?])\s+", text)
    chunks = []
    current = ""
    for sentence in sentences:
        while len(sentence) > 300:
            split = sentence.rfind(" ", 0, 300)
            split = split if split > 80 else 300
            chunks.append(sentence[:split].strip())
            sentence = sentence[split:].strip()
        if len(current) + len(sentence) + 1 > 300 and current:
            chunks.append(current)
            current = ""
        current = (current + " " + sentence).strip()
    if current:
        chunks.append(current)

    with kokoro_lock:
        if kokoro_engine is None:
            kokoro_engine = Kokoro(str(KOKORO_MODEL), str(KOKORO_VOICES))
        segments = []
        sample_rate = 24000
        for chunk in chunks:
            samples, sample_rate = kokoro_engine.create(chunk, voice="bf_emma", speed=1.0, lang="en-gb")
            segments.append(samples)
            segments.append(np.zeros(int(sample_rate * 0.2), dtype=np.float32))
    output = io.BytesIO()
    sf.write(output, np.concatenate(segments), sample_rate, format="WAV", subtype="PCM_16")
    return output.getvalue()


def request_ollama(path: str, payload: dict | None = None) -> dict:
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(
        OLLAMA_URL + path,
        data=body,
        headers={"Content-Type": "application/json"},
        method="GET" if body is None else "POST",
    )
    with urllib.request.urlopen(req, timeout=120) as response:
        return json.load(response)


def norm(value: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", value.lower()).strip()


def transcribe(wav_base64: str) -> str:
    if not WHISPER.exists() or not WHISPER_MODEL.exists():
        raise RuntimeError("Whisper is not installed at the configured paths.")
    audio = base64.b64decode(wav_base64, validate=True)
    if len(audio) > MAX_BODY or not audio.startswith(b"RIFF") or audio[8:12] != b"WAVE":
        raise ValueError("Please provide a WAV recording under 40 MB.")
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as wav:
        wav.write(audio)
        wav.flush()
        result = subprocess.run(
            [str(WHISPER), "-ng", "-m", str(WHISPER_MODEL), "-f", wav.name, "-l", "en"],
            capture_output=True,
            text=True,
            timeout=180,
        )
    if result.returncode:
        raise RuntimeError(result.stderr[-1200:] or "Transcription failed.")
    lines = re.findall(r"\[\d\d:\d\d:\d\d\.\d+ --> [^]]+\]\s*(.*)", result.stdout)
    transcript = " ".join(line.strip() for line in lines).strip()
    if not transcript:
        raise ValueError("No speech was detected. Try a clearer recording.")
    return transcript


def generate_report(transcript: str, baseline: str) -> dict:
    transcript = transcript.strip()[:20000]
    if len(transcript) < 25:
        raise ValueError("Please record a little more speech for an analysis.")
    schema = {
        "type": "object",
        "properties": {
            "summary": {"type": "string"},
            "insights": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "observation": {"type": "string"},
                        "quote": {"type": "string"},
                        "possible_meaning": {"type": "string"},
                        "alternative": {"type": "string"},
                    },
                    "required": ["observation", "quote", "possible_meaning", "alternative"],
                },
            },
        },
        "required": ["summary", "insights"],
    }
    prompt = (
        "You are InnerLens, a careful communication reflection assistant. "
        "Use only the user's transcript below. Write UK English and address the person as 'you'. "
        "Create up to three modest observations about what the user SAID, with a short quote copied EXACTLY from the transcript. "
        "One recording cannot establish a tendency, pattern, trait, or motive. Do not make such claims. "
        "Do not claim to know emotions, personality, mental health, or anyone else's speech. "
        "Keep possible meanings tentative and offer a plausible alternative. "
        "If evidence is thin, give one simple observation. The baseline is the user's self-description, not fact.\n\n"
        f"BASELINE:\n{baseline[:3000]}\n\nTRANSCRIPT:\n{transcript}"
    )
    raw = request_ollama("/chat", {
        "model": OLLAMA_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "format": schema,
        "stream": False,
        "options": {"temperature": 0.2},
    })
    generated = json.loads(raw["message"]["content"])
    insights = []
    normalised_transcript = norm(transcript)
    seen_quotes = set()
    for item in generated.get("insights", [])[:3]:
        quote = str(item.get("quote", "")).strip().strip('“”"')
        if len(quote) < 8 or norm(quote) not in normalised_transcript or norm(quote) in seen_quotes:
            continue
        seen_quotes.add(norm(quote))
        insights.append({
            "id": f"insight-{len(insights) + 1}",
            "observation": str(item.get("observation", "")).strip(),
            "quote": quote,
            "possible_meaning": str(item.get("possible_meaning", "")).strip(),
            "alternative": str(item.get("alternative", "")).strip(),
        })
    if not insights:
        raise RuntimeError("The analysis did not produce a verifiable excerpt. Please try again.")
    return {"summary": "A few observations from your recording, grounded in your words.", "insights": insights,
            "sample_health": {"label": "Sample Apple Health context", "sleep_hours": "7 h 20 min", "heart_rate": "78 bpm", "note": "Illustrative data only. Not read from Apple Health."}}


def generate_baseline_reflection(answers: list[str]) -> dict:
    if len(answers) != 3 or any(len(answer.strip()) < 10 for answer in answers):
        raise ValueError("Please answer all three questions before creating your reflection.")
    schema = {
        "type": "object",
        "properties": {"reflection": {"type": "string"}},
        "required": ["reflection"],
    }
    prompt = (
        "You are InnerLens, a warm and careful self-reflection guide. Write UK English. "
        "Based ONLY on the three self-descriptions below, write a second-person initial reflection "
        "of 75 to 110 words. Start with 'From what you have told me,'. "
        "Mention a stated strength or preference, what matters to the person, and a difficulty they described. "
        "Use tentative language. Do not diagnose, assign personality traits, infer hidden motives, "
        "or claim you observed their real behaviour. End with one gentle question to check whether the reflection fits. "
        "Return only the requested JSON.\n\n"
        + "\n".join(f"Answer {i + 1}: {answer.strip()[:1500]}" for i, answer in enumerate(answers))
    )
    raw = request_ollama("/chat", {
        "model": OLLAMA_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "format": schema,
        "stream": False,
        "options": {"temperature": 0.2},
    })
    reflection = str(json.loads(raw["message"]["content"]).get("reflection", "")).strip()
    if len(reflection) < 50:
        raise RuntimeError("The baseline reflection was too short. Please try again.")
    return {"reflection": reflection}


class Handler(BaseHTTPRequestHandler):
    def send_json(self, data: dict, status: int = 200) -> None:
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/api/status":
            try:
                names = [item["name"] for item in request_ollama("/tags").get("models", [])]
                ollama = any(name.startswith(OLLAMA_MODEL) for name in names)
            except Exception:
                ollama = False
            self.send_json({"whisper": WHISPER.exists() and WHISPER_MODEL.exists(), "ollama": ollama,
                            "kokoro": KOKORO_MODEL.is_file() and KOKORO_VOICES.is_file()})
            return
        path = ROOT / ("index.html" if self.path == "/" else self.path.lstrip("/"))
        if not path.resolve().is_relative_to(ROOT) or not path.is_file():
            self.send_error(404)
            return
        content_type = "text/html" if path.suffix == ".html" else "text/css" if path.suffix == ".css" else "application/javascript"
        body = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > MAX_BODY * 2:
                raise ValueError("Recording is too large.")
            data = json.loads(self.rfile.read(size))
            if self.path == "/api/transcribe":
                self.send_json({"transcript": transcribe(data["wav_base64"])})
            elif self.path == "/api/baseline-reflection":
                self.send_json(generate_baseline_reflection(data["answers"]))
            elif self.path == "/api/analyse":
                self.send_json(generate_report(data["transcript"], data.get("baseline", "")))
            elif self.path == "/api/tts":
                audio = synthesize(str(data["text"]))
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(audio)))
                self.end_headers()
                self.wfile.write(audio)
            elif self.path == "/api/feedback":
                choice = data.get("choice")
                if choice not in ("Accurate", "Not accurate", "Unsure"):
                    raise ValueError("Invalid feedback choice.")
                feedback[str(data.get("id", ""))] = choice
                self.send_json({"saved": True, "choice": choice})
            else:
                self.send_error(404)
        except (ValueError, KeyError, RuntimeError, urllib.error.URLError, subprocess.TimeoutExpired) as exc:
            self.send_json({"error": str(exc)}, 400)


if __name__ == "__main__":
    print("InnerLens prototype: http://127.0.0.1:8765", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
