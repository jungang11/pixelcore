# 08. 오픈소스 공개 대비 설계 (라이선스·Credits·배포)

- 작성일: 2026-12-07 (사용자 추가 요구사항 반영)
- 원칙: 개인 실사용을 먼저 완성한다. 공개 가능성은 처음부터 구조에 반영한다. **원격 push와 공개 배포는 사용자 승인 후에만 한다.**
- 법률 자문이 아니다. MIT 라이선스의 일반적 조건에 따른 실무 설계이며, 불확실한 항목은 [불확실]로 표시했다.

---

## 1. 라이선스 구조

| 대상 | 라이선스 | 저작권자 | 위치 |
|---|---|---|---|
| upstream 전체 (`skills/pixelcore/`, README, CHANGELOG) | MIT | © 2026 Shikhar | 루트 `LICENSE` (**수정 금지**) |
| 신규 스킬·CLI (`skills/pxa/`) | MIT (우선 검토안) | © 2026 <공개용 저작권자 표기> (D-08) | `skills/pxa/LICENSE` |
| Unity 패키지 (`unity/com.<scope>.pxa/`) | MIT | 같음 | `LICENSE.md` (UPM 관례) |
| 예제 (`examples/`) | MIT (또는 CC0 검토) | 같음 | `examples/LICENSE` |
| Unity 샘플 (`unity-sample/`) | MIT | 같음 | `unity-sample/LICENSE` |
| 설계 문서 (`Docs/Project/`) | 저장소 라이선스 따름 | | 공개 전 내부 정보 점검 (§7) |

### 옵션 비교 (D-08)

| 옵션 | 설명 | 장점 | 단점 |
|---|---|---|---|
| **A (추천)** | 루트 LICENSE는 upstream 그대로 둔다. 신규 디렉터리마다 자체 MIT LICENSE, 루트 `NOTICE.md`에 경계 표 | 기여 경계가 명확. 각 패키지를 단독 배포할 때 그대로 동봉 가능. upstream 병합 무충돌 | 파일 수가 늘어남 |
| B | 루트 LICENSE에 저작권 줄 추가 (`© 2026 Shikhar`, `© 2026 <신규>`) | 단순 | upstream 파일 수정 → 병합 충돌, 경계 흐림 |
| C | 신규 부분을 다른 라이선스(Apache-2.0 등)로 | 특허 조항 | 혼합 라이선스로 복잡해짐. 요구는 MIT 우선 |

## 2. 기여 내역 구분 (O-02)
- **디렉터리 경계**: upstream = `skills/pixelcore/`, 루트 `LICENSE`·`README.md`·`CHANGELOG.md`·`.gitignore`. 신규 = 그 외 전부 (`NOTICE.md`의 표로 명시).
- **커밋 경계**: upstream 병합은 merge 커밋으로만 들여온다. 신규 커밋은 upstream 경로를 건드리지 않는다. 검사: `git diff <UPSTREAM.md에 기록된 동기화 커밋> -- skills/pixelcore LICENSE CHANGELOG.md README.md`가 비어야 한다. upstream/main과 비교하면 upstream이 앞서 나갔을 때 거짓 차이가 난다 (M4부터 pre-push 점검).
- **변경 이력**: upstream `CHANGELOG.md`는 그대로 두고, 신규 컴포넌트별 `CHANGELOG.md`(skills/pxa, unity 패키지)를 둔다.
- **불가피한 upstream 수정**이 생기면 `patches/NNNN-설명.patch`로 분리하고 `UPSTREAM.md`에 기록한다. 가능하면 upstream PR로 제안한다 (D-09).

## 3. 출처·Credits·독립 프로젝트 고지 (O-03, O-06)

`NOTICE.md` 초안 골자:
```text
<제품명> is an independent project built on pixelcore (https://github.com/xikhar/pixelcore),
© 2026 Shikhar, MIT License. It is not affiliated with, endorsed by, or an official product of
the pixelcore authors. The pixelcore engine, scripts and references under skills/pixelcore/
are included unmodified from upstream commit <hash> (see UPSTREAM.md).
```
- 공개 README 첫 화면, Unity 패키지 `description`, 스킬 SKILL.md `description`에 "based on pixelcore, independent project"를 적는다.
- **이름 (D-01)**: 제품명·패키지 ID·CLI 이름에 `pixelcore`를 주 이름으로 쓰지 않는다. 예: `PXA` / `<name> for Unity`. "pixelcore 기반"은 설명 문구에서만 쓴다. 상표 등록 여부는 확인하지 않았다 [불확실]. 혼동 회피가 목적이다.
- 패키지 ID 스코프(`com.<scope>.*`)에 개인 이메일이나 실명을 쓰지 않는다. 공개용 핸들 또는 조직명을 쓴다.

## 4. 원본 갤러리·샘플 에셋 권리 (O-07)

| 폴더 | 출처 (gallery.md:12-14) | 판단 | 조치 |
|---|---|---|---|
| `gallery/source/` | upstream 저자의 이전 게임 실제 프레임 | 저장소 MIT 범위에 포함되어 공개된 것으로 보이나, 원 게임 권리 관계는 확인 불가 [불확실] | fork에는 upstream 그대로 둔다. **신규 배포물·홍보 이미지·예제에는 쓰지 않는다** |
| `gallery/made-with-engine/` | 에이전트가 엔진으로 만든 결과 | upstream 자산 (MIT) | 위와 동일 |
| `gallery/generated/` | 이미지 모델 `google/nano-banana-2.1/edit` 생성물 | AI 생성물의 저작권 귀속과 모델 이용약관 조건이 불확실 [불확실] | 위와 동일. 특히 재배포 번들에서 제외 |

- 신규 README와 문서의 이미지는 **PXA로 직접 생성한 결과만** 쓴다 (출처 기록: 스펙 파일과 생성 명령).
- Unity 패키지, CLI 배포 번들, 예제 zip에는 `assets/gallery/`를 포함하지 않는다 (번들 스크립트 제외 목록).

## 5. 외부 의존성 정책 (O-04)

| 의존성 | 종류 | 라이선스 | 재배포 | 판단 |
|---|---|---|---|---|
| Node.js | 실행 환경 (사용자 설치) | MIT 등 | 번들하지 않음 | 문제 없음 |
| Chrome/Chromium/Edge | 실행 환경 (GPU 경로, 사용자 설치) | 독점/BSD 혼합 | 번들하지 않음 | 문제 없음 |
| ffmpeg | 선택 실행 환경 | LGPL/GPL (빌드에 따라) | **번들 금지**, PATH 탐지만 | 문제 없음 |
| Unity 패키지 `com.unity.2d.sprite`, `com.unity.test-framework` | manifest 의존 선언 | Unity Companion License | 재배포하지 않음 (Package Manager가 받음) | 문제 없음 |
| npm 패키지 | — | — | — | **0개 원칙.** 추가가 필요하면 사용자 승인 + `THIRD_PARTY_NOTICES.md` 기록 |

## 6. 독립 배포 단위별 동봉물 (O-05)

| 배포 단위 | 동봉 |
|---|---|
| Unity 패키지 (git URL / tarball) | `LICENSE.md`(신규 MIT), `THIRD_PARTY_NOTICES.md`(pixelcore 출처·MIT 전문. 패키지에 upstream 코드는 없지만 생성 도구의 출처로 명시), `README.md`(독립 프로젝트 고지), `CHANGELOG.md` |
| 스킬 + CLI (`skills/pxa/`) | `LICENSE`(신규 MIT). 형제 `skills/pixelcore/`(upstream LICENSE 포함)와 함께 설치되어야 함을 README에 명시 |
| 워크스페이스에 복사되는 엔진과 도구 (`.pxa/engine/`, `.pxa/engine/tools/`) | **upstream LICENSE 전문을 같이 복사** (`.pxa/engine/LICENSE.pixelcore`). MIT 조건: 상당 부분 사본에 고지 포함 |
| 게임 빌드 결과물 | 생성된 PNG에는 고지 의무가 없음 [I, MIT는 소프트웨어 사본 조건]. 엔진 코드를 게임에 넣지 않으므로 해당 없음 |

## 7. 개인정보·인증정보·로컬 정보 관리 (O-10)

| 위험 | 실제 사례 (이번 분석) | 대책 |
|---|---|---|
| 절대 경로 | upstream `record.json`에 `C:\Users\…` 절대 경로가 기록됨 [V-13] | PXA manifest는 상대 경로만 (게이트 `manifest-clean`). upstream 도구 출력물은 `build/`(gitignore)에만 |
| 사용자명·이메일 | 커밋 author 이메일 | 공개 전 git author를 GitHub noreply로 설정할지 결정 (D-13). 문서에 실명·이메일을 쓰지 않음 |
| 기기 정보 | GPU 문자열 (record.json `gpu`) | 리포트에만 기록, 커밋 금지 |
| 에이전트 도구 상태 | `.omc/` 폴더 (이번 세션에서 생성됨) | 로컬 `.git/info/exclude`에 등록 완료. M0에서 신규 `.gitignore` 규칙 검토 |
| 로컬 설정 | `.claude/settings.local.json`, Unity `Library/`, `UserSettings/` | `.gitignore` |
| 내부 문서 | `Docs/Project/`에 개인 작업 폴더 경로 | 문서는 `<개인 작업 폴더>` 같은 자리표시자를 씀. 공개 전 `check-public` 실행 |

`tools/check-public.mjs` (M0) 검사 항목: 드라이브 문자 절대 경로(`[A-Z]:\\Users`, `/Users/`, `/home/`), 이메일 정규식, `api[_-]?key|token|secret` 패턴, 큰 바이너리 신규 추가, upstream 경로 변경 여부.

## 8. 버전·릴리스 정책
- SemVer: `pxa` CLI와 Unity 패키지는 **같은 버전 번호로 함께 릴리스**한다 (manifest `schema`와 호환 표 유지).
- manifest `schema`가 바뀌면 major 또는 문서화된 마이그레이션. Unity 패키지는 이전 schema를 1개 이상 읽는다.
- 태그: `vX.Y.Z`. UPM git URL은 `?path=unity/com.<scope>.pxa#vX.Y.Z`.
- 릴리스 체크리스트 (M7): 테스트 통과, check-public 통과, NOTICE/UPSTREAM 갱신, 각 CHANGELOG, 예제 재생성, **사용자 승인 후 push·태그**.

## 9. 공개용 문서·예제·테스트 구성 (O-09)
| 항목 | 위치 | 단계 |
|---|---|---|
| 빠른 시작 (Windows/macOS) | `skills/pxa/README.md` + 공개 README | M7 |
| Unity 패키지 설치 | `unity/.../README.md`, `Documentation~/` | M7 |
| CLI 레퍼런스 | `skills/pxa/references/cli.md` (`--help`와 일치) | M4 |
| 에셋 제작 예제 | `examples/forest-platformer/` (스타일 + 캐릭터·적·소품·배경 스펙) | M6 결과 정리 |
| 문제 해결 | `skills/pxa/references/troubleshooting.md` (Chrome 탐색, D3D11, Import 순서 …) | M4~M7 |
| 테스트 | `node --test skills/pxa/test`, Unity `Tests/Editor` | M1~ |
| 에이전트 사용법 | SKILL.md (Claude Code), `AGENTS.md` (Codex) | M4 |

## 10. 현재 상태 체크리스트
- [x] upstream LICENSE·CHANGELOG·코드 무수정 (이번 세션 `git status`: 신규 `Docs/`만)
- [x] 로컬 도구 상태 폴더(.omc)를 커밋 대상에서 제외 (로컬 exclude)
- [ ] NOTICE.md, UPSTREAM.md (M0)
- [ ] 신규 디렉터리 LICENSE (M0)
- [ ] check-public 스크립트 (M0)
- [ ] 제품명·스코프 결정 (D-01, D-08)
