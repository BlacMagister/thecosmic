#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID != 0 ]]; then echo "Jalankan sebagai root dengan sudo bash."; exit 1; fi
if [[ $(uname -m) != x86_64 ]]; then echo 'Google Chrome Linux memerlukan VPS x86_64 (amd64).'; exit 1; fi
if ! command -v docker >/dev/null; then
  echo 'Memasang Docker Engine dari skrip resmi Docker'
  setup=$(mktemp)
  curl -fsSL https://get.docker.com -o "$setup"
  sh "$setup"
  rm -f "$setup"
fi
docker info >/dev/null
version=0edbea3c0feafed1ec8c3753b75824a890012b62
secret=/etc/thecosmic/pair
old=$(docker inspect --type container --format '{{.Config.Image}}' thecosmic-browser 2>/dev/null || true)
case "$old" in
  "thecosmic-browser:$version")
    docker start thecosmic-browser >/dev/null
    echo 'Chrome sudah terpasang. Kode tersimpan di /etc/thecosmic/pair.'
    exit 0 ;;
  thecosmic-browser:*)
    test -s "$secret" || { echo 'Kode VPS lama tidak ditemukan.'; exit 1; }
    docker volume inspect thecosmic_profiles >/dev/null ;;
  "") ;;
  *) echo 'Nama container dipakai layanan lain.'; exit 1 ;;
esac
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
base=https://raw.githubusercontent.com/BlacMagister/thecosmic/$version/vps
mkdir "$work/src"
for path in Cargo.toml Cargo.lock src/main.rs Dockerfile launch seccomp.json; do
  curl -fsSL --retry 3 "$base/$path" -o "$work/$path"
done
docker build -t "thecosmic-browser:$version" "$work"
install -d -m 700 /etc/thecosmic
install -m 600 "$work/seccomp.json" /etc/thecosmic/chrome.json
# Verify the sandbox before replacing the running version.
docker run --rm --init --security-opt no-new-privileges --security-opt seccomp=/etc/thecosmic/chrome.json \
  --shm-size=256m --entrypoint sh "thecosmic-browser:$version" -ec '
    /launch 1
    sleep 8
    pgrep -u 10001 -x chrome >/dev/null
    test -s /profiles/1/chrome/Default/History
    /launch stop
    test -s /profiles/1/chrome/Default/Preferences' || { echo 'Chrome gagal diuji. Container lama tetap dipertahankan.'; exit 1; }
if [[ ! -s $secret ]]; then
  od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$secret"
fi
chmod 600 "$secret"
candidate="thecosmic-upgrade-$$"
docker create --restart unless-stopped --name "$candidate" --security-opt seccomp=/etc/thecosmic/chrome.json \
  --security-opt no-new-privileges --pids-limit 384 --shm-size 256m \
  --mount type=volume,src=thecosmic_profiles,dst=/profiles \
  --mount "type=bind,src=$secret,dst=/run/pair,readonly" \
  --log-opt max-size=5m --log-opt max-file=2 "thecosmic-browser:$version"
if [[ -n $old ]]; then
  backup="thecosmic-backup-$(date +%s)"
  docker stop thecosmic-browser
  docker rename thecosmic-browser "$backup"
fi
docker rename "$candidate" thecosmic-browser
if ! docker start thecosmic-browser; then
  docker rename thecosmic-browser "$candidate"
  if [[ -n $old ]]; then docker rename "$backup" thecosmic-browser; docker start thecosmic-browser; fi
  exit 1
fi
echo 'Chrome terpasang. Buka https://thecosmic.my.id → Pilih profil.'
if [[ -n $old ]]; then
  echo "Kode lama tetap berlaku. Container lama berhenti dengan nama $backup."
else
  echo 'Klik Hubungkan VPS sekali. Kode rahasia VPS (jangan kirim ke chat):'
  cat "$secret"
  echo
fi
