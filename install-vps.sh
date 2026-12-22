#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID != 0 ]]; then echo "Jalankan sebagai root dengan sudo bash."; exit 1; fi
if ! command -v docker >/dev/null; then
  echo 'Memasang Docker Engine dari skrip resmi Docker'
  setup=$(mktemp)
  curl -fsSL https://get.docker.com -o "$setup"
  sh "$setup"
  rm -f "$setup"
fi
docker info >/dev/null
if docker container inspect thecosmic-browser >/dev/null 2>&1; then
  echo 'Container thecosmic-browser sudah ada. Kode tersimpan di /etc/thecosmic/pair.'
  exit 1
fi
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
version=f5178bb17780ea237ff33643061544710ad380ce
base=https://raw.githubusercontent.com/BlacMagister/thecosmic/$version/vps
mkdir "$work/src"
for path in Cargo.toml Cargo.lock src/main.rs Dockerfile launch; do
  curl -fsSL --retry 3 "$base/$path" -o "$work/$path"
done
docker build -t "thecosmic-browser:$version" "$work"
install -d -m 700 /etc/thecosmic
secret=/etc/thecosmic/pair
if [[ ! -s $secret ]]; then
  od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$secret"
fi
chmod 600 "$secret"
docker run -d --restart unless-stopped --name thecosmic-browser \
  --security-opt no-new-privileges --pids-limit 384 --shm-size 256m \
  --mount type=volume,src=thecosmic_profiles,dst=/profiles \
  --mount "type=bind,src=$secret,dst=/run/pair,readonly" \
  --log-opt max-size=5m --log-opt max-file=2 "thecosmic-browser:$version"
echo 'Buka https://thecosmic.my.id → pilih profil → Hubungkan VPS.'
echo 'Kode rahasia VPS (jangan kirim ke chat):'
cat "$secret"
echo
