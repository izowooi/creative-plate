import argparse
import sys

import time

from . import config, db, notify, pipeline, report

LOGIN_WARN_DAYS = 2  # 매일 한 번 도는 기준으로, 만료 하루 전에는 반드시 한 번 알리게 되는 값


def _record_login_expiry(ok: bool, expires: float | None) -> None:
    # 카탈로그와 만료 알림은 저장된 값을 본다. 다음 수집을 기다리지 않고 갱신 직후에 반영한다.
    if not (ok and expires):
        return
    conn = db.connect()
    db.set_kv(conn, "arca_login_expires", str(int(expires)))
    conn.close()
    print(f"로그인 만료: {time.strftime('%m월 %d일 %H:%M', time.localtime(expires))} (약 {(expires - time.time()) / 86400:.1f}일 남음)")


def cmd_login(args) -> int:
    from . import arca

    print("Chrome 창에서 arca.live에 직접 로그인하세요(2FA 포함). 로그인이 확인되면 창이 닫힙니다.")
    ok, expires = arca.interactive_login(timeout_sec=args.timeout, fresh=args.fresh)
    print("로그인 확인됨" if ok else "시간 초과: 로그인을 확인하지 못했습니다.")
    _record_login_expiry(ok, expires)
    return 0 if ok else 1


def cmd_session_export(args) -> int:
    from . import arca

    print(f"쿠키 {arca.export_session(args.path)}개를 {args.path}에 저장했습니다. 로그인 자격이므로 ssh로만 옮기고 옮긴 뒤 지우세요.")
    return 0


def cmd_session_import(args) -> int:
    from . import arca

    ok, expires = arca.import_session(args.path)
    print("가져오기 완료: 로그인 확인됨" if ok else "가져왔지만 로그인이 확인되지 않습니다(토큰 만료 가능).")
    _record_login_expiry(ok, expires)
    return 0 if ok else 1


def cmd_serve(args) -> int:
    from . import web

    web.serve(args.host, args.port)
    return 0


def login_expiry_message(expires_epoch: float, now: float) -> str | None:
    """만료가 LOGIN_WARN_DAYS 안으로 들어왔을 때만 알림 문구를 돌려준다."""
    days_left = (expires_epoch - now) / 86400
    if days_left >= LOGIN_WARN_DAYS:
        return None
    when = time.strftime("%m월 %d일 %H:%M", time.localtime(expires_epoch))
    state = "이미 만료됐습니다" if days_left <= 0 else f"{when}에 만료됩니다(약 {days_left:.1f}일 남음)"
    return f":hourglass_flowing_sand: arca.live 로그인이 {state}. `arca-crawler login` 또는 session-import로 갱신해 주세요."


def _warn_login_expiry(conn) -> None:
    expires = db.get_kv(conn, "arca_login_expires")
    if expires and (message := login_expiry_message(int(expires), time.time())):
        notify.send(message)


def cmd_risu_login(args) -> int:
    from . import risu

    print("Chrome 창에서 RisuAI 비밀번호를 직접 입력하세요. 메인 화면이 뜨면 창이 닫힙니다.")
    ok = risu.interactive_login()
    print("RisuAI 인증 확인됨" if ok else "시간 초과: 인증을 확인하지 못했습니다.")
    return 0 if ok else 1


def cmd_risu_upload(args) -> int:
    from . import risu

    conn = db.connect()
    if args.favorites:
        conn.execute(
            """INSERT INTO risu_uploads (card_id, status, detail, updated_at)
               SELECT card_id, 'queued', '', ? FROM favorites WHERE card_id NOT IN (SELECT card_id FROM risu_uploads WHERE status = 'done')
               ON CONFLICT(card_id) DO UPDATE SET status = 'queued', detail = '', updated_at = excluded.updated_at""",
            (db.now_iso(),),
        )
        conn.commit()
    print(f"RisuAI에 {risu.upload_queued(conn)}개 올림")
    failed = conn.execute("SELECT COUNT(*) FROM risu_uploads WHERE status = 'failed'").fetchone()[0]
    return 1 if failed else 0


def cmd_notify_test(args) -> int:
    text = ":white_check_mark: arca-crawler Slack 알림 테스트"
    if args.expiry:
        # 실제 만료 알림과 같은 문구를, 만료가 하루 남은 상황으로 가정해 보낸다.
        text = "[테스트] " + login_expiry_message(time.time() + 86400, time.time())
    ok = notify.send(text)
    print("전송됨" if ok else "전송 실패 또는 웹훅 미설정")
    return 0 if ok else 1


def cmd_schedule(args) -> int:
    from . import scheduler

    scheduler.run_forever()
    return 0


def cmd_nai_scan(args) -> int:
    conn = db.connect()
    pipeline.scan_nai_metadata(conn, rescan=args.rescan)
    return 0


def cmd_backfill_plan(args) -> int:
    conn = db.connect()
    pipeline.kst_day_range(args.from_date, args.to_date)  # 날짜 형식과 순서 검증
    db.set_kv(conn, "backfill_next", args.from_date)
    db.set_kv(conn, "backfill_until", args.to_date)
    db.set_kv(conn, "backfill_step_days", str(args.step))
    print(f"과거 보충 계획: {args.from_date}부터 {args.to_date}까지, 매일 {args.step}일씩")
    return 0


def cmd_status(args) -> int:
    conn = db.connect()
    q = lambda sql: conn.execute(sql).fetchone()[0]
    print(f"데이터 폴더: {config.DATA_DIR}")
    print(f"Realm 카드 {q('SELECT COUNT(*) FROM realm_cards')}개 (다운로드 {q('SELECT COUNT(*) FROM realm_cards WHERE file_path IS NOT NULL')}개, 실패 {q('SELECT COUNT(*) FROM realm_cards WHERE download_error IS NOT NULL')}개)")
    print(f"arca 게시글 {q('SELECT COUNT(*) FROM arca_posts')}개 (본문 수집 {q('SELECT COUNT(*) FROM arca_posts WHERE fetched_at IS NOT NULL')}개)")
    print(f"게시글↔카드 매핑 {q('SELECT COUNT(*) FROM post_cards')}건")
    nxt, until = db.get_kv(conn, "backfill_next"), db.get_kv(conn, "backfill_until")
    if nxt and until:
        print(f"과거 보충: {'완료' if nxt > until else f'다음 {nxt}부터, {until}까지'}")
    return 0


def cmd_collect(args) -> int:
    conn = db.connect()
    failed = False
    date_range = None
    if args.from_date:
        # 과거 날짜를 지정한 보충 수집. 그 기간의 arca 글만 훑고 Realm 최신 목록은 건너뛴다.
        date_range = pipeline.kst_day_range(args.from_date, args.to_date or args.from_date)
        args.skip_realm = True
    if not args.skip_realm:
        pipeline.collect_realm(conn, args.days)
    if not args.skip_arca:
        try:
            pipeline.collect_arca(conn, args.days, date_range=date_range, max_pages=80 if date_range else 10)
            pipeline.resolve_arca_cards(conn)
        except Exception as e:
            # arca가 막혀도 Realm 쪽 수집과 리포트는 끝까지 만든다. 종료 코드로 실패를 알린다.
            print(f"[arca] 수집 실패: {e}", file=sys.stderr)
            notify.send(f":warning: arca-crawler 수집 실패: {e}")
            failed = True
        if not failed and not date_range:
            try:
                done = pipeline.backfill_step(conn)
                if done and (db.get_kv(conn, "backfill_next") or "") > (db.get_kv(conn, "backfill_until") or ""):
                    notify.send(f":white_check_mark: arca-crawler 과거 보충 수집이 {done[1]}까지 모두 끝났습니다.")
            except Exception as e:
                print(f"[backfill] 실패: {e}", file=sys.stderr)
                notify.send(f":warning: arca-crawler 과거 보충 수집 실패: {e}")
                failed = True
        _warn_login_expiry(conn)
    if not args.no_download:
        pipeline.download_pending(conn, only_arca_linked=not args.include_realm_latest)
    print("리포트:", report.build(conn, days=args.report_days, only_arca_linked=not args.include_realm_latest))
    return 1 if failed else 0


def cmd_report(args) -> int:
    print("리포트:", report.build(db.connect(), days=args.days, only_arca_linked=not args.include_realm_latest))
    return 0


def cmd_recommend(args) -> int:
    from . import recommend

    conn = db.connect()
    picks = recommend.run(conn, days=args.days, top=args.top, only_arca_linked=not args.include_realm_latest)
    names = {r["id"]: r["name"] for r in conn.execute("SELECT id, name FROM realm_cards")}
    for p in picks:
        print(f"{p['rank']}. {names.get(p['card_id'], p['card_id'])} — {p['reason']}")
    if picks:
        lines = "\n".join(f"{p['rank']}. {names.get(p['card_id'], p['card_id'])}" for p in picks)
        link = f"\n{config.PUBLIC_URL}" if config.PUBLIC_URL else ""
        notify.send(f":sparkles: 이번 주 에셋봇 추천 {len(picks)}개\n{lines}{link}")
    print("리포트:", report.build(conn, days=args.days, only_arca_linked=not args.include_realm_latest))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="arca-crawler", description="arca.live 에셋봇 ↔ RisuRealm 수집기")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("login", help="arca.live 로그인 창을 띄운다(최초 1회, 세션 만료 시)")
    p.add_argument("--timeout", type=int, default=900)
    p.add_argument("--fresh", action="store_true", help="만료 전에 미리 갱신할 때: 이 프로필의 arca 쿠키를 지우고 다시 로그인한다")
    p.set_defaults(func=cmd_login)

    p = sub.add_parser("session-export", help="로그인 쿠키를 파일로 내보낸다(다른 머신으로 옮길 때)")
    p.add_argument("path")
    p.set_defaults(func=cmd_session_export)

    p = sub.add_parser("session-import", help="내보낸 로그인 쿠키를 이 머신 프로필에 넣는다")
    p.add_argument("path")
    p.set_defaults(func=cmd_session_import)

    p = sub.add_parser("serve", help="카탈로그 웹 서버")
    p.add_argument("--host", default=config.WEB_HOST)
    p.add_argument("--port", type=int, default=config.WEB_PORT)
    p.set_defaults(func=cmd_serve)

    p = sub.add_parser("risu-login", help="RisuAI 인증 창을 띄운다(최초 1회)")
    p.set_defaults(func=cmd_risu_login)

    p = sub.add_parser("risu-upload", help="올리기 대기 중인 카드를 RisuAI에 넣는다")
    p.add_argument("--favorites", action="store_true", help="아직 안 올린 즐겨찾기를 모두 대기열에 넣고 올린다")
    p.set_defaults(func=cmd_risu_upload)

    p = sub.add_parser("notify-test", help="Slack 알림 테스트")
    p.add_argument("--expiry", action="store_true", help="로그인 만료 알림 문구로 보낸다")
    p.set_defaults(func=cmd_notify_test)

    p = sub.add_parser("schedule", help="매일 수집·주간 추천을 정해진 시각에 실행하는 상시 스케줄러")
    p.set_defaults(func=cmd_schedule)

    p = sub.add_parser("backfill-plan", help="매일 수집 때 과거를 며칠씩 따라잡는 계획을 정한다")
    p.add_argument("--from-date", required=True, help="다음에 받을 날짜(KST)")
    p.add_argument("--to-date", required=True, help="보충할 마지막 날짜(KST, 포함)")
    p.add_argument("--step", type=int, default=2, help="하루에 따라잡을 일수")
    p.set_defaults(func=cmd_backfill_plan)

    p = sub.add_parser("nai-scan", help="받은 카드의 이미지에 NovelAI 생성 정보가 남아 있는지 검사한다(새 카드는 수집 때 자동)")
    p.add_argument("--rescan", action="store_true", help="이미 검사한 카드도 다시 본다")
    p.set_defaults(func=cmd_nai_scan)

    p = sub.add_parser("status", help="수집 현황")
    p.set_defaults(func=cmd_status)

    p = sub.add_parser("collect", help="일일 수집: Realm 최신 + arca 게시글 → 매핑 → 다운로드 → 리포트")
    p.add_argument("--days", type=float, default=2, help="며칠 전까지 훑을지(매일 돌리면 2일이면 겹쳐서 빠짐이 없다)")
    p.add_argument("--from-date", help="과거 보충 수집 시작일(KST, YYYY-MM-DD). 지정하면 --days 대신 이 기간의 글만 받는다")
    p.add_argument("--to-date", help="보충 수집 끝일(KST, 포함). 생략하면 시작일 하루")
    p.add_argument("--report-days", type=int, default=7)
    p.add_argument("--skip-realm", action="store_true")
    p.add_argument("--skip-arca", action="store_true")
    p.add_argument("--no-download", action="store_true")
    p.add_argument("--include-realm-latest", action="store_true", help="arca 글에 안 걸린 Realm 최신 카드까지 포함한다(기본은 arca 글에 걸린 카드만)")
    p.set_defaults(func=cmd_collect)

    p = sub.add_parser("report", help="HTML 리포트만 다시 만든다")
    p.add_argument("--days", type=int, default=7)
    p.add_argument("--include-realm-latest", action="store_true")
    p.set_defaults(func=cmd_report)

    p = sub.add_parser("recommend", help="최근 카드들을 AI로 분석해 추천을 만든다")
    p.add_argument("--days", type=int, default=7)
    p.add_argument("--top", type=int, default=5)
    p.add_argument("--include-realm-latest", action="store_true")
    p.set_defaults(func=cmd_recommend)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
