// .173 운영용 PM2 설정. 카탈로그 웹 서버만 상시 실행하고 수집은 launchd가 정해진 시각에 돌린다.
const path = require('path');
const project = process.env.ARCA_PROJECT_DIR || path.join(__dirname, '..');
module.exports = { apps: [{
  name: 'arca-catalog', cwd: project,
  script: path.join(project, '.venv/bin/python'), interpreter: 'none',
  args: '-m arca_crawler.cli serve',
  autorestart: true, restart_delay: 5000, max_restarts: 20, min_uptime: '30s', time: true,
  env: { PYTHONUNBUFFERED: '1', ARCA_CRAWLER_DATA: process.env.ARCA_CRAWLER_DATA || '/Volumes/sn850x/arca-crawler-data' },
}] };
