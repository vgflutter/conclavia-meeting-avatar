"""Offline terminal word evidence. Read mono PCM16LE at 24 kHz from stdin."""

import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
os.environ.update(
    HF_HUB_OFFLINE="1",
    TRANSFORMERS_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    NUMBA_DISABLE_JIT="1",
)

MAX_BYTES = 15 * 24_000 * 2
WEIGHTS = Path("../conclavia-avatar-kit/.local/latentsync-weights/whisper")
# Checkpoint and multilingual alignment-head mask, respectively.
PINS = {
    "base": (
        "ed3a0b6b1c0edf879ad9b11b1af5a0e6ab5db9205f891f668f8b0e6c6326e34e",
        "df4ed9bd2e15706030b1672dca667be45c1c656d0974cdc09460bf04868e56d1",
    ),
    "tiny": (
        "65147644a518d12f04e32d6f3b26facc3f8dd46e5390956a9424a650c0ce22b9",
        "38c55de9cb972381425f0f9c08044a80596812e308efd82a3415a3f1ef60887d",
    ),
}


def recognize(name, audio):
    import torch
    import whisper

    # Deserialize only the bytes we verified. Never resolve a model name
    # through Whisper's download path or accept a text prompt.
    raw = (WEIGHTS / (name + ".pt")).read_bytes()
    heads = whisper._ALIGNMENT_HEADS[name]
    digest = hashlib.sha256(raw).hexdigest()
    if (digest, hashlib.sha256(heads).hexdigest()) != PINS[name]:
        raise ValueError("Unverified local Whisper model")
    checkpoint = torch.load(io.BytesIO(raw), map_location="cpu", weights_only=True)
    model = whisper.Whisper(whisper.ModelDimensions(**checkpoint["dims"]))
    model.load_state_dict(checkpoint["model_state_dict"])
    model.set_alignment_heads(heads)
    model.eval()
    del checkpoint, raw

    result = model.transcribe(
        audio, language="it", fp16=False, temperature=0,
        condition_on_previous_text=False, word_timestamps=True, verbose=None,
    )
    words = [
        {
            "text": word["word"].strip(),
            "start": float(word["start"]),
            "end": float(word["end"]),
            "probability": float(word["probability"]),
        }
        for segment in result["segments"] for word in segment["words"]
    ]
    if not result["text"].strip() or not words:
        raise ValueError("Missing local Whisper transcript")
    return {"name": name, "sha256": digest, "text": result["text"].strip(), "words": words}


def main():
    pcm = sys.stdin.buffer.read(MAX_BYTES + 1)
    if not pcm or len(pcm) > MAX_BYTES or len(pcm) % 2:
        raise ValueError("Invalid PCM clip")
    samples = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-nostdin", "-f", "s16le", "-ac", "1",
         "-ar", "24000", "-i", "pipe:0", "-ar", "16000", "-f", "f32le", "pipe:1"],
        input=pcm, timeout=10, env={"PATH": os.environ["PATH"]},
    )
    import numpy as np
    import torch

    torch.set_num_threads(4)
    audio = np.frombuffer(samples, dtype="<f4").copy()
    return {"models": [recognize(name, audio) for name in PINS]}


if __name__ == "__main__":
    try:
        with contextlib.redirect_stdout(sys.stderr):
            payload = json.dumps(main(), ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        sys.stdout.buffer.write(payload.encode("utf-8"))
    except Exception as error:
        sys.exit(f"Offline terminal recognition failed ({type(error).__name__})")
