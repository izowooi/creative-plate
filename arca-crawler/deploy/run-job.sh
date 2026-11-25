#!/bin/zsh
# launchd가 부르는 수집·추천 실행기. 사용법: run-job.sh daily|weekly
# launchd는 로그인 셸 환경을 주지 않으므로 PATH와 데이터 경로를 여기서 정한다.
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export ARCA_CRAWLER_DATA="${ARCA_CRAWLER_DATA:-/Volumes/sn850x/arca-crawler-data}"
PROJECT="${ARCA_PROJECT_DIR:-/Volumes/sn850x/git/creative-plate/arca-crawler}"
PY="$PROJECT/.venv/bin/python"

if [[ ! -d "$ARCA_CRAWLER_DATA" ]]; then
  echo "$(date '+%F %T') 데이터 폴더가 없습니다(외장하드 미연결?): $ARCA_CRAWLER_DATA"
  exit 1
fi
cd "$PROJECT" || exit 1
echo "===== $(date '+%F %T') $1 시작"
case "$1" in
  daily)  "$PY" -m arca_crawler.cli collect ;;
  weekly) "$PY" -m arca_crawler.cli recommend --top 5 ;;
  *) echo "사용법: $0 daily|weekly"; exit 2 ;;
esac
code=$?
echo "===== $(date '+%F %T') $1 종료(code=$code)"
exit $code
