#!/usr/bin/env bash
# Publish the contents of one vault folder into content/.
# The vault is the source of truth; content/ is a committed copy so the GitHub
# Actions runner, which has no access to the vault, can build the site.
set -euo pipefail

VAULT="${VAULT:-$HOME/Vaults/Reboot primer}"
PUBLIC_DIR="${PUBLIC_DIR:-Book}"
SRC="$VAULT/$PUBLIC_DIR"
DEST="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/content"

if [[ ! -d "$SRC" ]]; then
  echo "error: publishable folder not found at '$SRC'" >&2
  echo "hint: override with VAULT=/path/to/vault PUBLIC_DIR=Folder $0" >&2
  exit 1
fi

# A present but empty source would mirror as a wipe. Refuse instead.
if [[ -z "$(find "$SRC" -name '*.md' -print -quit)" ]]; then
  echo "error: no notes found under '$SRC'; refusing to empty content/" >&2
  exit 1
fi

# Trailing slash on "$SRC/" copies the CONTENTS of the folder, so public URLs
# don't gain a "/Book" prefix.
#
# The landing page at content/index.md lives only in this repo, and --delete
# would remove it as "not present on the sender". GNU rsync spares --exclude'd
# files on the receiving side, but macOS ships openrsync, which does NOT: it
# deletes them. The explicit 'protect' filter rule is honored by both, so it is
# the portable way to keep the landing page. Keep the --exclude too; it stops a
# stray Book/index.md in the vault from overwriting the repo's landing page.
rsync -a --delete \
  --filter 'protect /index.md' \
  --exclude '/index.md' \
  --exclude '.DS_Store' \
  --exclude '*.base' \
  --exclude '.obsidian' \
  "$SRC/" "$DEST/"

# Cheap assertion rather than a silent regression if the rsync dialect changes.
if [[ ! -f "$DEST/index.md" ]]; then
  echo "error: content/index.md was removed by the sync; restore it before pushing" >&2
  echo "hint: 'git checkout content/index.md' recovers the committed landing page" >&2
  exit 1
fi

while IFS= read -r d; do
  printf '  %-24s %s notes\n' "$(basename "$d")" \
    "$(find "$d" -name '*.md' | wc -l | tr -d ' ')"
done < <(find "$DEST" -mindepth 1 -maxdepth 1 -type d | sort)

echo "total: $(find "$DEST" -name '*.md' | wc -l | tr -d ' ') notes in content/"
