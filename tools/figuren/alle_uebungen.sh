#!/usr/bin/env bash
# Trainer machen jede Übung vor: Cycles-Bildfolgen → neuronal rendern → in die App packen.
# Aufruf: bash tools/figuren/alle_uebungen.sh "<übungen|alle>" [trainer-ids…]   (ohne Trainer: alle 15)
# Protokoll: assets-src/figuren/uebungen.log. Fertige Bilder werden übersprungen – jederzeit fortsetzbar.
# STOP-Datei assets-src/figuren/uebungen.stop beendet den Lauf nach dem aktuellen Trainer (kein Lauf über Nacht).
# Endzeit BIS=HH:MM (Umgebung): kein Trainer mehr, wenn weniger als 35 min bleiben; das neuronale Rendern rechnet in
# Blöcken (sofort gespeichert) und beginnt keinen Block, der nicht vorher fertig wird. Rest läuft beim nächsten Mal weiter.
set -u
cd "$(dirname "$0")/../.."
export HF_HOME=D:/tools/hf HF_HUB_DISABLE_TELEMETRY=1 PYTHONIOENCODING=utf-8
BL=/d/tools/blender/blender.exe
PY=/d/tools/venv-figuren/Scripts/python.exe
HDR="D:/botprojekte/motion_arena/apps/mobile-web/public/arena/concepts/core-studio-light.hdr"
LOG=assets-src/figuren/uebungen.log
STOP=assets-src/figuren/uebungen.stop
EXS="$1"; shift
IDS=("$@")
[ ${#IDS[@]} -eq 0 ] && IDS=(lukas elena ken mia david aiko viktor nova matteo raven finn sara leo zara echo)
source <(sed -n '/^declare -A KLEIDUNG/,/^)/p' tools/figuren/alle_trainer.sh)
BIS_S=0
[ -n "${BIS:-}" ] && BIS_S=$(date -d "today $BIS" +%s)
export FIGUREN_BIS=$BIS_S
[ "$EXS" = "alle" ] && EXS=$(python -I -c "import json; print(','.join(json.load(open('tools/figuren/uebungen_texte.json', encoding='utf-8'))))")

for id in "${IDS[@]}"; do
  [ -f "$STOP" ] && { echo "$(date +%H:%M:%S) STOPP vor $id" | tee -a "$LOG"; break; }
  [ "$BIS_S" -gt 0 ] && [ $(( $(date +%s) + 2100 )) -gt "$BIS_S" ] && { echo "$(date +%H:%M:%S) ENDZEIT vor $id" | tee -a "$LOG"; break; }
  echo "$(date +%H:%M:%S) === $id" | tee -a "$LOG"
  blend=assets-src/figuren/blend/$id-sss.blend
  cyc=assets-src/figuren/uebungen/$id
  neu=assets-src/figuren/uebungen-neural/$id
  # Cycles nur für Übungen mit fehlenden Bildern
  need=()
  for ex in ${EXS//,/ }; do
    n=$(python -I -c "import re,io;s=io.open('tools/figuren/pose_uebungen.py',encoding='utf-8').read();print(re.search(r'\"$ex\": \{[^}]*\"frames\": (\d+)',s).group(1))")
    [ "$(ls "$cyc/$ex"/f_*.png 2>/dev/null | wc -l)" -lt "$n" ] && need+=("$ex")
  done
  if [ ${#need[@]} -gt 0 ]; then
    list=$(IFS=,; echo "${need[*]}")
    $BL -b "$blend" --python tools/figuren/render_uebung.py -- "$HDR" "D:/botprojekte/motion_arena/$cyc" "$list" 128 1620 1080 \
      >> "$LOG" 2>&1 || { echo "FEHLER Cycles $id" | tee -a "$LOG"; continue; }
  fi
  echo "$(date +%H:%M:%S) Cycles fertig $id" | tee -a "$LOG"
  desc=$($PY -c "import sys; sys.path.insert(0,'tools/figuren'); import gesicht_hochrechnen as g; print(g.BESCHREIBUNG['$id'])")
  $PY tools/figuren/neural_uebung.py "$cyc" "assets-src/gesichter/hoch/$id.png" "$neu" \
    "$desc, wearing ${KLEIDUNG[$id]} and black running sneakers with orange soles" "$EXS" 0.40 >> "$LOG" 2>&1 \
    || { echo "FEHLER Neural $id" | tee -a "$LOG"; continue; }
  fertig=1
  for ex in ${EXS//,/ }; do
    # nur vollständige Übungen packen (halbe Schleifen gehören nicht in die App)
    if [ "$(ls "$neu/$ex"/f_*.png 2>/dev/null | wc -l)" -lt "$(ls "$cyc/$ex"/f_*.png 2>/dev/null | wc -l)" ] \
       || [ ! -d "$cyc/$ex" ]; then fertig=0; continue; fi
    read -r mode cycle < <(python -I -c "import re,io;s=io.open('tools/figuren/pose_uebungen.py',encoding='utf-8').read();m=re.search(r'\"$ex\": \{[^}]*\"mode\": \"(\w+)\", \"frames\": \d+, \"cycle\": ([\d.]+)',s);print(m.group(1),m.group(2))")
    python -I tools/figuren/pack_uebung.py "$neu/$ex" "assets-src/figuren/neural-png/$id/squat_000.png" \
      "apps/mobile-web/public/arena/renders/$id/$ex" "$mode" "$cycle" >> "$LOG" 2>&1 || echo "FEHLER Pack $id $ex" | tee -a "$LOG"
  done
  if [ $fertig = 1 ]; then echo "$(date +%H:%M:%S) FERTIG $id" | tee -a "$LOG"
  else echo "$(date +%H:%M:%S) TEILWEISE $id (Rest beim nächsten Lauf)" | tee -a "$LOG"; fi
done
echo "$(date +%H:%M:%S) STAPEL ENDE" | tee -a "$LOG"
