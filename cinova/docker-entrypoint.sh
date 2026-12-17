#!/bin/sh
# Start CINOVA as the non-root "node" user.
# A host-mounted data disk (for example on Render) can be owned by root,
# so make the data directory writable first, then drop privileges.
set -eu

DATA_DIR="${DATA_DIR:-/app/data}"
mkdir -p "$DATA_DIR/uploads"
chown -R node:node "$DATA_DIR"

exec gosu node "$@"
