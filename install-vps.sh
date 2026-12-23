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
version=5e1452f12772f73b4553b87f544384d6560a7157
secret=/etc/thecosmic/pair
report_connection() {
  local lines
  for _ in {1..20}; do
    lines=$(docker logs --tail 4 thecosmic-browser 2>&1 || true)
    case "${lines##*$'\n'}" in
      'VPS connected') echo 'VPS terhubung. Buka kembali https://thecosmic.my.id dan pilih profil.'; return 0 ;;
    esac
    sleep 1
  done
  case "$lines" in
    *'Cloudflare HTTP 401'*) echo 'Kode belum cocok. Buka Pilih profil → Ganti koneksi VPS dan cocokkan dengan /etc/thecosmic/pair.' ;;
    *'Cloudflare HTTP 409'*) echo 'Koneksi VPS lain masih aktif. Tunggu dan periksa kembali.' ;;
    *) echo 'Koneksi belum terkonfirmasi. Periksa sudo docker logs --tail 5 thecosmic-browser.' ;;
  esac
  return 1
}
old=$(docker inspect --type container --format '{{.Config.Image}}' thecosmic-browser 2>/dev/null || true)
case "$old" in
  "thecosmic-browser:$version")
    docker start thecosmic-browser >/dev/null
    report_connection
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
docker run --rm --security-opt no-new-privileges "thecosmic-browser:$version" --check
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
  echo "Kode lama dipertahankan. Container lama berhenti dengan nama $backup."
  report_connection
else
  echo 'Klik Hubungkan VPS sekali. Kode rahasia VPS (jangan kirim ke chat):'
  cat "$secret"
  echo
fi
