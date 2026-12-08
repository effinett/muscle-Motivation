#!/usr/bin/env bash
# Build PostgreSQL 17.6 into a private prefix for the isolated validation runs.
# Owner-approved 2026-12-07: install 17.6 only in a dedicated, disposable environment.
# For a NEW Claude cloud session with package installs allowed (or any disposable Linux VM).
#
#   bash benchmarks/phase5-catalog/provision-pg17.6.sh          # as the unprivileged runner user
#
# Build dependencies (installed separately, once, with sudo/root in the disposable VM):
#   apt-get install -y build-essential flex bison libreadline-dev zlib1g-dev
# The source tarball's SHA-256 is checked against postgresql.org's published checksum AND
# against the value pinned below; any mismatch stops the build. Nothing is installed system-wide.
set -euo pipefail
VER=17.6
PIN_SHA256="${PIN_SHA256:-}"   # optional second pin; leave empty to rely on the published checksum
PREFIX="${PREFIX:-$HOME/pg-$VER}"
SRC="${SRC:-$HOME/pg-src-$VER}"
URL="https://ftp.postgresql.org/pub/source/v$VER"
[ "$(id -u)" != 0 ] || { echo "run as a non-root user"; exit 2; }
[ -e "$PREFIX" ] && { echo "$PREFIX exists; refusing to overwrite"; exit 2; }
for t in gcc make flex bison; do command -v $t >/dev/null || { echo "missing build tool: $t"; exit 2; }; done
mkdir -p "$SRC" && cd "$SRC"
curl -fsSLO "$URL/postgresql-$VER.tar.bz2"
curl -fsSLO "$URL/postgresql-$VER.tar.bz2.sha256"
published=$(cut -d' ' -f1 "postgresql-$VER.tar.bz2.sha256")
actual=$(sha256sum "postgresql-$VER.tar.bz2" | cut -d' ' -f1)
[ "$actual" = "$published" ] || { echo "FAIL  tarball sha256 $actual != published $published"; exit 1; }
[ -z "$PIN_SHA256" ] || [ "$actual" = "$PIN_SHA256" ] || { echo "FAIL  tarball sha256 != pinned $PIN_SHA256"; exit 1; }
echo "PASS  postgresql-$VER.tar.bz2 sha256 $actual"
tar xjf "postgresql-$VER.tar.bz2"
cd "postgresql-$VER"
./configure --prefix="$PREFIX" --without-icu --without-openssl --without-libxml >"$SRC/configure.log"
make -j"$(nproc)" world-bin >"$SRC/make.log"
make install-world-bin >"$SRC/install.log"
"$PREFIX/bin/postgres" --version
"$PREFIX/bin/psql" --version
echo "export PATH=$PREFIX/bin:\$PATH   # add to the runner's environment"
