#!/usr/bin/env bash
# ==========================================================================
# publish-adel.sh — ينشر مجلد frontend من هذا المستودع إلى
#   https://nour2005-11.github.io/adel/
# داخل مستودع الموقع الشخصي Nour2005-11.github.io (فرع main).
#
# الاستخدام:
#   ./scripts/publish-adel.sh              # نشر
#   ./scripts/publish-adel.sh --dry-run    # معاينة ما سيُنشر فقط
#
# المتطلبات: git + صلاحية push على المستودعين (gh auth login أو SSH).
# ==========================================================================
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$REPO_ROOT/frontend"
SITE_REPO="${SITE_REPO:-https://github.com/Nour2005-11/Nour2005-11.github.io.git}"
WORK_DIR="${WORK_DIR:-$HOME/.cache/adel-pages}"
TARGET="adel"
DRY_RUN=0
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=1

[[ -f "$SRC/index.html" ]] || { echo "✗ لم يُعثر على frontend/index.html"; exit 1; }

if [[ -d "$WORK_DIR/.git" ]]; then
  git -C "$WORK_DIR" fetch -q origin main
  git -C "$WORK_DIR" reset -q --hard origin/main
else
  mkdir -p "$(dirname "$WORK_DIR")"
  git clone -q "$SITE_REPO" "$WORK_DIR"
fi

rm -rf "$WORK_DIR/$TARGET"
mkdir -p "$WORK_DIR/$TARGET"
cp -a "$SRC/." "$WORK_DIR/$TARGET/"
rm -rf "$WORK_DIR/$TARGET/node_modules"

cd "$WORK_DIR"
if [[ -z "$(git status --porcelain "$TARGET")" ]]; then
  echo "✓ لا تغييرات — الموقع منشور بأحدث نسخة بالفعل."
  exit 0
fi

echo "سيُنشر إلى https://nour2005-11.github.io/$TARGET/"
git status --short "$TARGET" | head -40

if [[ $DRY_RUN -eq 1 ]]; then
  echo "(--dry-run) لم يُرفع أي شيء."
  exit 0
fi

git add "$TARGET"
git -c user.name="${GIT_AUTHOR_NAME:-ADL Deploy}" \
    -c user.email="${GIT_AUTHOR_EMAIL:-deploy@adl.ps}" \
    commit -q -m "deploy: ADL frontend from Adel_Shiraa@$(git -C "$REPO_ROOT" rev-parse --short HEAD)"
git push -q origin main
echo "✓ تم الرفع. GitHub Pages يحدّث الموقع خلال ~1 دقيقة:"
echo "  https://nour2005-11.github.io/$TARGET/"
