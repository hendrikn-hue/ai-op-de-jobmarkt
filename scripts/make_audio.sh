#!/usr/bin/env bash
set -euo pipefail
IN="$1"; OUT="$2"
TMP=$(mktemp -d)
# Hoofdstem: Vlaamse stem Dena (Microsoft nl-BE-DenaNeural via edge-tts).
python3 -c "import edge_tts" 2>/dev/null || pip install -q edge-tts --break-system-packages
[ -f "$HOME/.ccr/ca-bundle.crt" ] && export SSL_CERT_FILE="$HOME/.ccr/ca-bundle.crt"
PROXY_ARGS=(); [ -n "${HTTPS_PROXY:-}" ] && PROXY_ARGS=(--proxy "$HTTPS_PROXY")
STEM="dena"
ok=0
for try in 1 2 3; do
  if edge-tts "${PROXY_ARGS[@]}" --voice nl-BE-DenaNeural --rate=-3% -f "$IN" --write-media "$TMP/raw.mp3" 2>"$TMP/err.txt" && [ -s "$TMP/raw.mp3" ]; then ok=1; break; fi
  sleep 5
done
if [ "$ok" = 1 ]; then
  SRC="$TMP/raw.mp3"
else
  # Terugvalstem: piper (Nederlandse stem), als edge-tts niet werkt.
  STEM="piper"
  echo "edge-tts faalde, terugval op piper: $(tail -1 "$TMP/err.txt")" >&2
  VDIR="$HOME/voices"
  python3 -c "import piper" 2>/dev/null || pip install -q piper-tts --break-system-packages
  if [ ! -f "$VDIR/nl-rdh-medium.onnx" ]; then
    mkdir -p "$VDIR"
    curl -sL -o "$VDIR/nl.tgz" https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-nl-rdh-medium.tar.gz
    tar xzf "$VDIR/nl.tgz" -C "$VDIR"
  fi
  i=0
  while IFS= read -r line || [ -n "$line" ]; do
    [ -z "${line// }" ] && continue
    i=$((i+1))
    printf '%s\n' "$line" | python3 -m piper -m "$VDIR/nl-rdh-medium.onnx" --length-scale 1.05 --sentence-silence 0.4 -f "$TMP/p$(printf %03d $i).wav" 2>/dev/null
  done < "$IN"
  ffmpeg -loglevel error -f lavfi -i anullsrc=r=22050:cl=mono -t 0.9 "$TMP/gap.wav"
  : > "$TMP/list.txt"
  for f in "$TMP"/p*.wav; do echo "file '$f'" >> "$TMP/list.txt"; echo "file '$TMP/gap.wav'" >> "$TMP/list.txt"; done
  ffmpeg -loglevel error -y -f concat -safe 0 -i "$TMP/list.txt" "$TMP/raw.wav"
  SRC="$TMP/raw.wav"
fi
ffmpeg -loglevel error -y -i "$SRC" -af "loudnorm=I=-16:TP=-1.5" -ac 1 -ar 44100 -b:a 96k "$OUT"
rm -rf "$TMP"
echo "stem=$STEM"
ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
