# 07. Unity 연동 및 테스트 계획 (Phase 5·6 준비)

- 작성일: 2026-12-07 · 상태: **계획 (이번 세션에서 Unity 프로젝트는 만들지 않음)**
- Unity API 관련 내용은 이번 세션에서 실행하지 않았다. 모두 **[I] 설계 가정**이며, M2 스파이크와 EditMode 테스트로 확정한다.

---

## 1. 대상 버전과 환경

| 항목 | 제안 | 비고 |
|---|---|---|
| 기준 Unity | **6000.3 LTS** (개발 PC에 설치되어 있음) | 결정 D-02 |
| 최저 지원 | 6000.0 LTS | 패키지 `"unity": "6000.0"`. batchmode 테스트 1회로 근거를 확보한다 (`06` §4) |
| 렌더 파이프라인 | URP + 2D Renderer | 2D 템플릿 기준 |
| 의존 패키지 | `com.unity.2d.sprite` (Sprite Editor Data Provider), 테스트: `com.unity.test-framework` | 런타임 의존 없음 |
| 샌드박스 위치 | fork 밖 별도 폴더 (예: `<개인 작업 폴더>/pxa-sandbox`) | 결정 D-06. 패키지는 `file:` 경로로 참조 |

## 2. Import 설정 (PxaPostprocessor가 적용)

| 설정 | 값 | 이유 |
|---|---|---|
| textureType | Sprite (2D and UI) | |
| spriteImportMode | Multiple (정적 1장이어도 일관성을 위해 Multiple) | 이름 규칙 통일 |
| spritePixelsPerUnit | manifest `texture.ppu` | 스타일 공통 |
| filterMode | Point | 법칙 1 |
| textureCompression | Uncompressed | 팔레트 색 보존 |
| mipmapEnabled | false | |
| wrapMode | Clamp | |
| alphaIsTransparency | true | 가장자리 색 번짐 방지 |
| npotScale | None | 시트가 2의 거듭제곱이 아님 |
| maxTextureSize | 텍스처 크기 이상인 가장 작은 2의 거듭제곱 (최대 플랫폼 한도) | 기본 2048보다 큰 시트·배경이 조용히 축소되는 것을 방지 |
| spriteMeshType | FullRect | 셀 고정·pivot 정확성. Tight는 선택 |
| sRGB | true (albedo). P2 normal은 false | |
| 사용자 재정의 | manifest에 없는 항목(플랫폼 오버라이드 등)은 건드리지 않음 | 사용자 조정 보존 |

## 3. 슬라이싱과 안정 ID

- `SpriteDataProviderFactories` → `ISpriteEditorDataProvider` → `SetSpriteRects(SpriteRect[])` → `Apply()`. OnPreprocessTexture 안에서 실행.
- `SpriteRect.name = sprite.name`, `spriteID = new GUID(manifest id)`, `rect`·`pivot`은 `05` §5.3에 따라 변환, `alignment = Custom`.
- **참조 유지의 핵심 가정**: 씬·프리팹·clip은 스프라이트를 (텍스처 GUID, 서브에셋 fileID)로 참조한다. fileID는 스프라이트의 내부 ID와 이름 매핑(`ISpriteNameFileIdDataProvider`)에 따라 정해진다. 이름과 spriteID를 고정하면 fileID도 유지된다고 가정한다.
  - M2 스파이크에서 반드시 확인할 것: (a) 같은 이름으로 재생성, (b) 프레임 추가, (c) 프레임 삭제, (d) 애니메이션 순서 변경.
  - 삭제된 프레임을 참조하던 곳은 Missing이 된다. 이것은 정상 동작으로 문서화한다.
- Import 순서: PNG와 manifest가 동시에 바뀌면 Unity가 어느 쪽을 먼저 Import할지 보장하지 않는다 [I].
  - 1차 대응: `OnPreprocessTexture`에서 `context.DependsOnSourceAsset(manifestPath)`로 의존을 등록한다. Asset Database v2가 manifest 변경 시 PNG를 다시 Import하고, 캐시도 올바르게 유지된다 [I, 스파이크 S1-j].
  - 경합 방어: PNG 파일 sha256 ≠ `manifest.texture.sha256`이면 이전 rect를 유지하고 오류를 남기지 않는다 (CLI가 PNG를 바꾼 직후, manifest를 바꾸기 직전에 갱신이 끼어든 경우).
  - 대비책: 의존성 등록이 동작하지 않으면 `OnPostprocessAllAssets`에서 `ImportAsset(ForceUpdate)`를 호출한다. 재진입 방지 키는 내용 필드 해시이고 `userData`에 저장한다.
- 전체 스파이크 항목은 `06_DEVELOPMENT_PLAN.md` S1 표 (a–j)를 따른다.

## 4. AnimationClip 생성

- 바인딩: `EditorCurveBinding.PPtrCurve(path, typeof(SpriteRenderer), "m_Sprite")`. `path` 기본값은 `""`이고, SpriteRenderer가 자식 오브젝트에 있으면 설정으로 바꾼다. 키프레임은 `ObjectReferenceKeyframe { time = 누적(dur)/fps, value = sprite }`이고, 마지막 프레임 유지를 위해 끝 시각에 키를 하나 더 둔다.
- (P1) `frames[].events` → `AnimationUtility.SetAnimationEvents`. `frames[].points` → 자식 Transform 위치 커브 (소켓).
- `clip.frameRate = fps`, `AnimationClipSettings.loopTime = loop`.
- 기존 `.anim`이 있으면 `AnimationUtility.SetObjectReferenceCurve`로 커브만 교체한다 (파일 GUID 유지, 사용자가 추가한 이벤트는 보존할지 여부는 정책 결정, 기본 보존).
- UI(Image) 바인딩은 P1 옵션 (`typeof(UnityEngine.UI.Image)`, `m_Sprite`).
- (P1) AnimatorController: 없을 때만 생성. 기본 상태는 첫 루프 애니메이션.

## 5. Phase 5 테스트 매트릭스

| # | 항목 | 방법 | 판정 |
|---|---|---|---|
| U1 | 텍스처 Import 설정 | EditMode 테스트가 TextureImporter 값 확인 | §2 표와 일치 |
| U2 | 투명 배경·픽셀 품질 | Game 뷰 + Pixel Perfect Camera, 1×/정수배 스크린샷 | 가장자리 번짐 없음, 체커 위 테두리 깨끗 |
| U3 | Filter/Compression/PPU | U1 + 실제 단위 크기 측정 (32px = 1 unit) | 일치 |
| U4 | Sprite Slicing | 스프라이트 수·이름·rect | manifest와 일치 |
| U5 | Pivot·프레임 정렬 | (1) 발 행 아래 가장자리의 월드 y = transform y (절대 검사) (2) 프레임끼리의 발 위치 비교 | 둘 다 오차 0 |
| U6 | AnimationClip 생성·재생 | 길이 = frames/fps, loop 플래그, Play 모드 재생 | 일치, 끊김 없음 |
| U7 | SpriteRenderer·UI 적용 | 씬 배치, UI Image에 스프라이트 지정 | 정상 표시 |
| U8 | Tilemap·Sprite Atlas (해당 시) | Atlas 패킹 후 표시 | Point 유지, 번짐 없음 |
| U9 | 동일 에셋 재생성·갱신 | 스펙 색 변경 → 빌드 → 자동 재Import | 씬에 새 색 반영 |
| U10 | 에셋 참조 유지 | 재생성 전후 프리팹·clip·씬 참조 fileID 비교 (EditMode) | 동일 |
| U11 | 패키지 제거 내성 | 패키지 제거 후 씬 열기, Play | 에셋 정상 (U1 설계의 핵심 성질) |
| U12 | 플레이어 빌드 | Windows 빌드에 패키지 어셈블리 미포함 확인 | 미포함 |
| U13 | Console | 전체 Import·Play 중 오류·경고 | 0 (필터 없이 1회 확인) |

### 5.1 Unity MCP 사용 원칙 (사용자 전역 규칙 준수)
- MCP는 **조회와 검증 중심**으로 쓴다: 계층·컴포넌트 확인, Console 확인, 테스트 실행, 스크린샷.
- 씬 저장, 프리팹 Apply, 에셋 삭제, ProjectSettings·Package 변경은 **사용자 명시 승인 후**에만 한다.
- `execute_code`는 승인된 좁은 작업에서만 쓴다 (예: 참조 fileID 덤프).
- 자동화가 가능한 검증은 MCP 대신 EditMode 테스트와 batchmode(`-runTests`)로 재현 가능하게 만든다.

## 6. Phase 6 실사용 검증 시나리오 (소형 2D 플랫폼 게임)

| 단계 | 내용 | 기록할 지표 |
|---|---|---|
| 1 | 자연어 요구: "숲 속 작은 기사, 슬라임·박쥐 적, 상자·등불, 3층 배경, HP 바" | |
| 2 | 스타일 `forest` 정의 (팔레트 ≤ 48색, 32 PPU) | 소요 시간 |
| 3 | 플레이어 캐릭터 스펙 | 게이트 통과까지 반복 횟수 |
| 4 | idle / walk / jump / attack(P1) / hurt(P1) | 애니메이션당 소요 시간 |
| 5 | 적 2종 (createPlan/quadruped), 소품 2종 (GPU) | |
| 6 | 배경 3레이어(P1) 또는 1장(P0), HP 바·버튼(P1) | |
| 7 | `pxa build --all` | 총 빌드 시간 |
| 8 | Unity 자동 Import | 수동 개입 횟수 (목표 0) |
| 9 | 씬 구성 (Tilemap 바닥은 임시 Unity 기본 타일), Pixel Perfect Camera | |
| 10 | 조작·애니메이션 재생 (간단한 PlayerController, 패키지 외부 코드) | 발 흔들림 여부 |
| 11 | 수정 요구: "망토 빨강, 슬라임 더 크게" | |
| 12 | 재생성 → Unity 갱신 | 깨진 참조 수 (목표 0), 소요 시간 |
| 13 | 전체 품질 확인 (1×, 정수배 화면) | 사용자 판정 |

- **성공 판단은 반복 제작 지표로 한다.** 수정 1건에서 Unity 반영까지 5분 이하, 수동 개입 0, 참조 손실 0, 팔레트 일관성 유지.
- 게임 코드(PlayerController 등)는 샌드박스 프로젝트에만 두고 패키지에 넣지 않는다.

## 7. URP 2D 사용 지침 (사용자 문서용 초안)
- baked 조명 에셋: `Sprite-Unlit-Default` 머티리얼 또는 Global Light 2D 강도 1.0. 2D 라이트를 추가하면 명암이 이중으로 들어간다.
- Pixel Perfect Camera: Assets PPU = 스타일 PPU, 기준 해상도는 게임 설계값 (예: 320×180 / 480×270).
- flipX 정책: 스타일 광원이 좌상단이면 왼쪽을 보는 캐릭터의 명암이 반전된다. 문제가 되면 `facing.flip: "drawn"`(P1)이나 정면 위 광원 `[0, -1]`을 쓴다.
- flipX 1px 이동: figure의 중심선은 열 중앙(x+0.5)이고 pivot은 열 경계이므로 뒤집을 때 1px 이동이 생길 수 있다 (D-16).

---

## 9. S1 확정 사항 (2026-12-07, `12_S1_RESULTS.md`) — §3·§4보다 우선
- **Import 방식: U1 확정.** ScriptedImporter는 쓰지 않는다 (패키지를 제거하면 clip이 사라져 요건 h와 충돌).
- 슬라이스 호출 순서: `SetSpriteRects` → `SetNameFileIdPairs`(삭제된 이름 유지) → `Apply()`. `ISpriteNameFileIdDataProvider`는 6000.3 + `com.unity.2d.sprite` 1.0.0에서 사용 가능.
- manifest 변경 감지는 **2중 필수**:
  - (1) `DependsOnSourceAsset`. manifest만 바뀐 경우에 동작한다 (S1-i, j). 이동·이름 변경 직후에는 동작하지 않는다.
  - (2) `OnPostprocessAllAssets`에서 manifest 내용 키를 TextureImporter `userData`와 비교하고, 다르면 PNG를 강제로 다시 Import한다. 이동된 경로도 이 단계에서 처리한다.
- clip 찾기: 기존 `.anim`은 **라벨 또는 userData에 기록한 GUID로 찾는다.** PNG 경로에서 clip 경로를 유도하지 않는다 (S1-e: 이동 후 clip이 중복 생성되고 Animator의 clip이 갱신되지 않음).
- 샌드박스와 테스트 프로젝트는 짧은 경로에 둔다 (260자 제한으로 패키지 Import 오류가 난다). 드라이브 여유 공간을 먼저 확인한다 (10GB 이상).
- 미검증: S1-i5의 원인 불명 실패 1회, 위 수정안 (1)(2)의 실제 동작, 애니메이션 이름 변경, 6000.0 → M2 EditMode 테스트로 확인한다.
