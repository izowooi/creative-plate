// .173 운영용 PM2 설정. 카탈로그 웹 서버와 수집 스케줄러를 상시 실행한다.
// launchd 작업은 외장 볼륨 접근이 막혀 멈추므로 스케줄도 PM2 아래에서 돌린다.
const path = require('path');
const project = process.env.ARCA_PROJECT_DIR || path.join(__dirname, '..');
const base = {
  cwd: project, script: path.join(project, '.venv/bin/python'), interpreter: 'none',
  autorestart: true, restart_delay: 5000, max_restarts: 20, min_uptime: '30s', time: true,
  env: { PYTHONUNBUFFERED: '1', ARCA_CRAWLER_DATA: process.env.ARCA_CRAWLER_DATA || '/Volumes/sn850x/arca-crawler-data',
         PATH: `${process.env.HOME}/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin` },
};
module.exports = { apps: [
  { ...base, name: 'arca-catalog', args: '-m arca_crawler.cli serve' },
  { ...base, name: 'arca-scheduler', args: '-m arca_crawler.cli schedule' },
] };
