# 07. Unity 연동 및 테스트 계획 (Phase 5·6 준비)

- 작성일: 2026-12-07 · 상태: **M2 구현 (2026-12-07, §10)**, **M3 장면 Import (2026-12-07, §11)**. §1–§8은 계획 원문이고, §9(S1), §10(M2 구현), §11(장면)이 우선한다.
- Unity API 관련 내용은 이번 세션에서 실행하지 않았다. 모두 **[I] 설계 가정**이며, M2 스파이크와 EditMode 테스트로 확정한다.

---

## 1. 대상 버전과 환경

| 항목 | 제안 | 비고 |
|---|---|---|
| 기준 Unity | **6000.3 LTS** (개발 PC에 설치되어 있음) | 결정 D-02 |
| 최저 지원 | ~~6000.0 LTS~~ (대체: 보장하지 않음, D-02) | 패키지 `"unity": "6000.3"`. 6000.0은 batchmode 테스트로 확인하기 전까지 지원을 주장하지 않는다 (`06` §4, 미실시) |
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

- 바인딩: `EditorCurveBinding.PPtrCurve(path, typeof(SpriteRenderer), "m_Sprite")`. `path` 기본값은 `""`이고, SpriteRenderer가 자식 오브젝트에 있으면 설정으로 바꾼다. 키프레임은 `ObjectReferenceKeyframe { time = 누적(dur)/fps, value = sprite }`이고, ~~마지막 프레임 유지를 위해 끝 시각에 키를 하나 더 둔다~~ (대체: 마지막 프레임의 `dur` > 1일 때만 닫는 키를 둔다, §10 M-01).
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

## 10. M2 구현 (2026-12-07) — §2–§4, §9보다 우선

패키지 `unity/com.pixelcoreunity.pxa` (Editor 전용 asmdef `PixelcoreUnity.Pxa.Editor`, 참조 `Unity.2D.Sprite.Editor`). 런타임 코드·Node 의존 없음. 생성물은 표준 TextureImporter 설정(.meta)과 `.anim`이므로 패키지를 지워도 남는다 (U1, S1-h).

| 파일 | 역할 |
|---|---|
| `Editor/PxaJson.cs` | 무의존 JSON 파서 + 해시용 압축 정규 JSON(`05` §1 E-23). 키 UTF-16 정렬, ECMAScript 숫자 표기, `JSON.stringify` 문자열 이스케이프 |
| `Editor/PxaManifest.cs` | manifest 모델·검증(오류 = 적용 안 함, 메모 = 적용 + 경고), 내용 키, integrity 검사, 좌표 변환 `PxaCoordinates` (`05` §5.3) |
| `Editor/PxaTextureImport.cs` | Import 설정, `SetSpriteRects` → `SetNameFileIdPairs`(삭제된 이름 유지) → `Apply`, `userData` 기록 |
| `Editor/PxaPostprocessor.cs` | `OnPreprocessTexture`(의존성 등록 + 적용, 조용함), `OnPostprocessAllAssets`(내용 키 검사·강제 재Import, clip 빌드, 모든 Console 메시지) |
| `Editor/PxaClipBuilder.cs` | 라벨로 clip 찾기, 제자리 갱신, 내용이 같으면 쓰지 않음 |
| `Editor/PxaSettings.cs` | 프로젝트 설정 (Project Settings > Pixelcore for Unity (PXA)) |
| `Editor/PxaMenu.cs` | Assets > PXA > Reimport PXA Sheets, GameObject > PXA > Use Unlit Sprite Material |
| `Editor/PxaShowcase.cs` | PXA > Create Showcase Scene / Showcase Fit to View / Zoom 1x·2x·4x (2026-12-07 추가, 아래 줄) |
| `Tests/Editor/` | EditMode 테스트 63개 (§10.5 리뷰 반영 후), fixture `Fixtures~/hero.{png,pxa.json}` (= `examples/sd-hero`의 `pxa build hero`, `~` 폴더라 Unity가 Import하지 않음) |

- Showcase (2026-12-07): `Assets/__PxaShowcase__/Showcase.unity`에 모든 PXA clip을 시트별 묶음·clip별 셀(SpriteRenderer + Animator + TextMesh 라벨 `<asset> / <anim> / <view>`)로 회색 배경 + 어두운 배경 두 벌 배치. clip마다 controller 1개(`Controllers/<asset>__<clip>__<clip GUID 앞 8자>.controller`, 비루프 clip은 마지막 프레임 0.5 s 유지 후 재시작), 재빌드는 루트 GameObject만 교체하고 씬·controller·`Backdrop.png` GUID 유지. 배치(줄당 셀 수·시트 열 수·어두운 블록 아래/오른쪽)는 Game view 크기에서 정수 배율이 가장 큰 것을 고르고, 1x도 안 되면 먼저 어두운 블록을 빼고 회색 격자만으로 1x 이상을 찾고 (2026-12-08, 로그에 적음), 그래도 안 되면 잘라내지 않고 축소(픽셀 퍼펙트 아님, 로그에 배율). URP Pixel Perfect Camera는 리플렉션으로 붙임(패키지 의존성 없음). Play 모드에서 재생. 테스트 9개 (EditMode 합계 72)

### 10.1 동작
- PXA 시트 판정: `<name>.png` 옆에 `<name>.pxa.json`. `texture.file`은 쓰지 않는다 (이름 변경에 안전).
- `OnPreprocessTexture`: `DependsOnSourceAsset(manifest 경로)` 등록 → 파싱·검증 실패면 중단 → PNG 파일 sha256 ≠ `texture.sha256`이면 중단 (이전 rect·설정·userData 유지) → 적용. 적용 값: Sprite / Multiple / PPU(`texture.ppu`, 없으면 설정값) / Point / Uncompressed / mip off / Clamp / sRGB / alpha FromInput / alphaIsTransparency / NPOT None / FullRect / `maxTextureSize` = 크기 이상의 2의 거듭제곱(최소 32, 최대 16384). 플랫폼 오버라이드와 isReadable은 건드리지 않는다.
- `userData` = `pxa;v<ImportVersion>;<내용 키>`. 내용 키 = `integrity`를 뺀 manifest의 jsonHash (손대지 않았으면 `integrity`와 같다). 공백을 넣지 않는다 (.meta YAML이 긴 값을 공백에서 접는다).
- `OnPostprocessAllAssets`: Import·이동된 PNG와 manifest마다 검사. manifest 오류 → 경고 1회, 이전 스프라이트 유지. PNG 불일치 → manifest가 Import·이동된 경우만 경고 (CLI는 PNG를 먼저 쓰므로 PNG만 바뀐 순간은 정상, 조용히 넘김). integrity 불일치 → 적용하고 경고. `userData` ≠ 내용 키 → `ImportAsset(png, ForceUpdate)` (이동·이름 변경 뒤 의존성이 안 걸리는 S1-i, PNG가 manifest보다 먼저 Import된 첫 빌드). ~~같은 (PNG, 키)의 강제 재Import는 한 refresh에 1회 (`delayCall`로 초기화).~~ (대체: §10.5 M-15 루프 가드)
- clip: 라벨 `pxa`, `pxa.tex.<PNG GUID>`, `pxa.clip.<clip>`로 찾는다 (라벨은 `.anim.meta`에 있어 이동해도 유지). 없으면 `<PNG 폴더>/<asset.id>__<clip>.anim`에 만든다 ~~(이름이 차 있으면 고유 이름)~~ (대체: §10.5 M-11, M-19). 있으면 `SetObjectReferenceCurve`로 SpriteRenderer.m_Sprite 커브만 교체하고 ~~다른 경로의 m_Sprite 커브는 지운다~~ (대체: §10.5 M-12) (사용자 커브·이벤트 유지). 키·fps·loop가 같으면 쓰지 않는다 (VCS 잡음 없음). manifest에서 빠진 애니메이션의 clip은 그대로 둔다.
- Console 메시지는 모두 `OnPostprocessAllAssets`(메인 프로세스)에서 낸다. `OnPreprocessTexture`는 병렬 Import 작업자 프로세스에서 돌 수 있기 때문이다. 메시지는 `[PXA]` 접두어, 사용자가 고칠 문제는 경고(오류 아님), 같은 내용은 세션당 1회.

### 10.2 결정

| # | 결정 | 이유 | 대안 |
|---|---|---|---|
| M-01 | 닫는 키는 마지막 프레임 `dur` > 1일 때만, 시각 (Σdur − 1)/fps | Unity sprite clip 길이 = 마지막 키 + 1/frameRate. 항상 끝에 키를 두면(§4 원문, S1 스파이크) 루프가 1프레임 길어짐 (테스트로 발견: idle 4/6 s → 5/6 s) | 원문 유지 |
| M-02 | manifest 변경 감지 = 의존성 + 내용 키 (S1 §5-1 필수) | 이동 후 의존성 미동작 (S1-i) | 의존성만 |
| M-03 | clip은 라벨로 찾음, 경로 유도 안 함 (S1 §5-2) | 이동 후 clip 중복 (S1-e) | clip .meta userData + 전체 검색 |
| M-04 | integrity 불일치 = 적용 + 경고 | 사람이 pivot 등을 고친 의도를 존중. 다음 `pxa build`는 exit 4로 막으므로 알림 | 적용 거부 |
| M-05 | `schema` ≠ 1, internalID 충돌(S1 §5-3), 범위 밖 rect·pivot = 적용 안 함 + 경고 | 잘못된 rect로 참조를 깨지 않게 | 부분 적용 |
| M-06 | alpha `binary`·`soft` 모두 alphaIsTransparency on. 모르는 값은 soft로 처리 + 경고 | `05` §10 (soft는 유지) | soft만 on |
| M-07 | lighting `baked` → 세션당 1회 Log(경고 아님) + 메뉴로만 Sprite-Unlit-Default 지정 | 기존 렌더러를 자동으로 바꾸지 않음 | 자동 변경 |
| M-08 | 설정 = `ProjectSettings/PixelcoreUnityPxaSettings.asset` (값을 바꿀 때만 생성): clip 바인딩 경로(기본 `""`), 기본 PPU, 조명 힌트 | Unity 전용 값은 manifest에 두지 않음 (core/adapter). 바인딩 경로는 프로젝트 전체 하나 | 에셋별 설정 (P1) |
| M-09 | fixture를 패키지 `Tests/Editor/Fixtures~`에 커밋, 테스트 변형(픽셀·프레임 추가/삭제·pivot)은 C#에서 만들고 integrity를 다시 계산 | Unity 테스트가 Node 없이 돌게. Node CLI integrity = C# 정규 해시를 fixture로 교차 확인 | 테스트마다 CLI 실행 |
| M-10 | 패키지 설치 시 프로젝트의 모든 텍스처가 1회 재Import됨 | Texture postprocessor 버전이 모든 텍스처의 Import 의존성에 들어감 (S1-h와 같은 현상). 피할 수 없음 → 문서화 | — |

### 10.3 테스트 매트릭스 상태 (§5)

| # | 상태 | 근거 |
|---|---|---|
| U1 | **PASS** | EditMode `Import_AppliesTextureSettings` (457×491 → maxTextureSize 512) |
| U2 | 미실시 | Game 뷰·Pixel Perfect Camera 육안 확인 필요 (gap) |
| U3 | **PASS (부분)** | PPU 32·Point·비압축 EditMode, 단위 크기는 U5 테스트가 `bounds`로 확인. Pixel Perfect Camera 측정은 미실시 |
| U4 | **PASS** | `Import_SlicesSpritesWithConvertedRectsAndPivots` (56개 이름·rect·pivot) |
| U5 | **PASS** | `Pivot_FootRowBottomEdgeEqualsTransformY`: 12개 idle 프레임에서 최저 불투명 행의 아래 가장자리 월드 y = transform y (오차 1e-4) |
| U6 | **PASS** | `Clips_OnePerAnimation_*` (길이 = Σdur/fps, 키·시각·loop·라벨), 수동: Smoke 씬 Play에서 idle 상태 재생(normalizedTime 증가, 길이 1 s = 6프레임/6 fps). 끊김 육안 확인은 안 함 |
| U7 | **부분** | SpriteRenderer + Animator (Smoke 씬). UI Image는 미실시 |
| U8 | 미실시 | 해당 시 (P1) |
| U9 | **PASS** | EditMode `Regenerate_PixelChange_*`, 수동: `belt: true` + idle 4→6 프레임 재빌드가 자동 반영 |
| U10 | **PASS** | EditMode: 픽셀 변경·프레임 추가·삭제 후 재추가(같은 fileID)·manifest만 변경·이동/이름 변경 후 변경에서 fileID와 clip GUID 동일. 수동: Smoke 씬·controller 참조 동일 (WORK_LOG 2026-12-07 (7)) |
| U11 | 미재실시 | S1-h(스파이크) PASS. M2 패키지로 제거 시험은 안 함 (gap) |
| U12 | 미실시 | asmdef `includePlatforms: ["Editor"]`로 구조상 제외. 플레이어 빌드로 확인 안 함 (gap) |
| U13 | **PASS** | 수동 Import·재빌드·Play 동안 `[PXA]` 오류·경고 0 (필터 없이 확인). MCP 브리지 자체 경고 1건만 있음 |

EditMode 테스트 실행: Unity Test Runner(MCP `run_tests`)로 43/43 (최초), 리뷰 반영 후 63/63 (§10.5). 로컬 `file:` 패키지의 테스트를 보려면 프로젝트 `Packages/manifest.json`에 `"testables": ["com.pixelcoreunity.pxa"]`가 필요하다. 테스트는 `Assets/__PxaTests__`만 만들고 지운다.

### 10.4 남은 일 (M2 이후)
- 6000.0 LTS(보장 안 함, D-02), macOS 확인.
- **병렬 Import(작업자 프로세스)**: 프로젝트 설정 변경이라 켜서 시험하지 않았다 (gap). 대신 Console 메시지를 메인 프로세스로 모으고(§10.1) 루프 가드를 둔다 (M-15).
- 에셋별 clip 바인딩 경로, UI Image 바인딩, AnimatorController 생성, events/points (P1).
- U2, U11(M2 패키지로), U12 확인.

### 10.5 독립 리뷰 반영 (2026-12-07)

| # | 결정 | 회귀 테스트 |
|---|---|---|
| M-11 | clip 생성 시 `.anim` importer userData에 자기 GUID를 쓴다 (`pxa;guid=<GUID>;path=<바인딩 경로, URL 인코딩>`). 기록된 GUID ≠ 자기 GUID = 복사본 → 무시하고 덮어쓰지 않는다. 같은 clip 이름 후보가 여럿이면 정규 경로 `<폴더>/<id>__<clip>.anim`이 우선. 복사본 경고는 "복사본은 그대로 둠, 원본 갱신"만 말하고 원본 삭제를 권하지 않는다. 참고: 6000.3의 `AssetDatabase.CopyAsset`은 라벨·userData를 복사하지 않았다 (테스트 출력). 테스트는 라벨·userData까지 복사된 최악의 경우(파일 단위 복사)를 재현 | `Clips_DuplicatedClip_OriginalUpdates_CopyUntouched` |
| M-12 | 바인딩 경로가 바뀌면 **PXA가 마지막에 쓴 경로**(clip userData)의 커브만 지운다. 다른 경로의 사용자 sprite 커브는 유지. 같으면 쓰지 않음 | `Clips_UserCurveOnOtherPathSurvives_NoOpReimportKeepsBytes` (바이트 비교) |
| M-13 | 라벨 `pxa.asset.<id>` 추가. 텍스처 라벨의 GUID가 더는 살아 있지 않으면(경로 없음·파일 없음·역조회 불일치) 같은 asset id·clip 이름의 clip을 인수하고 라벨을 새 텍스처로 바꾼다 | `DeletedAndReaddedSheet_UpdatesTheSameClips` |
| M-14 | 시트별 검사를 try/catch로 감싸 예외를 경고로 바꾼다. JSON 숫자는 TryParse, 무한대·NaN은 파싱 오류 | `Parse_RejectsInvalidJson("1e999")` |
| M-15 | 루프 가드: 강제 재Import 뒤에도 userData가 적용되지 않으면 그 시트·키는 다시 강제하지 않고 세션당 1회 경고. 병렬 Import는 켜지 않는다 (ProjectSettings 변경) | `LoopGuard_ForcedReimportThatDoesNotApply_WarnsOnceAndStops` |
| M-16 | 숫자 표기 = ECMAScript Number::toString 정확 구현 (BigInteger로 반올림 구간 계산, 같은 길이 후보는 가까운 쪽, 동률은 짝수). 런타임 double 포매터에 의존하지 않음. CLI는 manifest 숫자를 유한·\|x\| < 1e15로 제한 (`05` §12 E-32) | Node 벡터 8개 + 기존 12개 |
| M-17 | ImportVersion이 바뀌면 `[InitializeOnLoad]` + `delayCall`로 userData 버전이 다른 시트만 재Import (세션·버전당 1회 검사) | `ImportVersion_OutdatedSheetsAreReimported` |
| M-18 | PXA 텍스처에 Sprite Editor "Slice on Import"가 켜져 있으면 Apply 때 지우고 Log 1회 (2D Sprite의 재슬라이스가 manifest rect를 덮지 않게). 공급자 인터페이스가 internal이라 직렬화 속성 `m_SpriteSheet.m_SpriteCustomMetadata.m_Entries`로 처리 | `SliceOnImport_IsTurnedOffOnApply` |
| M-19 | 라벨은 있는데 clip을 못 불러오면(Library 재구축 순서) 만들지 않고 `delayCall`로 최대 3회 재시도. 정규 경로에 다른 파일이 있으면 경고만 하고 `" 1.anim"`은 절대 만들지 않는다 | (재현 어려움, 미작성) |
| M-20 | manifest에 `texture.ppu`가 없을 때만 `DependsOnCustomDependency("pxa/ppu")`. 설정 값은 `RegisterCustomDependency`로 등록 (에디터 시작·설정 변경 시) | `Ppu_WithoutManifestPpu_FollowsSettingThroughCustomDependency` |
| M-21 | sprite id = 소문자 hex 32자, 전부 0 금지. 아니면 적용 안 함 + 경고 | `Validation_ReportsContractViolations` |
| M-22 | package.json 의존성 `com.unity.modules.animation`, `com.unity.modules.imageconversion` 추가. imageconversion은 테스트(PNG 디코드)용인데 UPM에 개발 전용 의존성이 없어 일반 의존성으로 둔다. `"unity": "6000.3"` 유지 (D-02) | — |
| M-23 | 설정 화면의 재Import 버튼은 `delayCall`로 실행. 경고의 컨텍스트 객체는 경고를 낼 때만 로드. manifest 파싱·PNG sha256은 한 Import 주기 안에서 (경로, 수정 시각, 크기) 키로 캐시하고 다음 에디터 틱에 비운다 | — |
| M-24 | 테스트 강화: 내부 훅으로 preprocess 횟수를 세고, fallback을 끈 상태에서 manifest만 바꾸면 PNG Import가 정확히 1회(`DependsOnSourceAsset` 단독 증명), fallback을 켜도 1회. 손수정 테스트는 PNG 강제 재Import 없이 clip 재빌드 확인. 삭제 프레임 테스트는 `.meta` nameFileIdTable의 "이름: fileID" 유지 확인. 프리셋 의존 2048 단정 제거 | `ManifestOnlyChange_DependencyAlone_ImportsPngOnce`, `ManifestOnlyChange_WithFallback_StillOneImport` 등 |

- 발견: `GUIDFromAssetPath`·`GUIDToAssetPath`는 방금 지운 에셋에도 값을 돌려준다 (같은 경로를 쓰는 테스트에서 clip이 생성되지 않음). 경로 점유와 텍스처 생존은 파일 존재와 역조회로 판정한다.
- 수동 확인: 이전 버전으로 만든 Smoke 프로젝트 clip 13개가 메뉴 재Import로 새 라벨·userData를 얻고 GUID 13개·스프라이트 fileID 56개 변화 0, `" 1.anim"` 0개, `Assets/Art/PXA` 관련 Console 경고 0.

## 11. 장면 Import (M3, 2026-12-07)

계약: 05 §13 (`pxa-scene`). 코드: `Editor/PxaSceneManifest.cs`, `Editor/PxaSceneImport.cs`, `Runtime/PxaSceneParallax.cs`.
테스트: `Tests/Editor/PxaSceneImportTests.cs` (fixture `Tests/Editor/Fixtures~/scene/`, CLI 재조립 프레임 `yard_expected_*.png` 포함).

### 11.1 동작

| 단계 | 내용 |
|---|---|
| 텍스처 | `OnPreprocessTexture`: 시트 manifest가 없고 `<scene>.pxa.json`(format `pxa-scene`)이 그 PNG를 나열하면, 그 텍스처 항목으로 만든 합성 시트 manifest로 `PxaTextureImport.Apply` (Point, 비압축, FullRect, PPU, 이름 기반 스프라이트 id). manifest에 source dependency. sha256이 다르면 적용 안 함 |
| 모으기 | `OnPostprocessAllAssets`에서 바뀐 manifest·텍스처의 장면을 모아 바로 `Sync` (sheet clip과 같은 흐름. `delayCall`은 포커스 없는 편집기에서 오래 미뤄져 버렸다) |
| Sync | 모든 PNG가 있고 sha256이 맞고 적용됐는지 확인 → 아니면 waiting / stale / 강제 재Import(최대 2회, 그 뒤 "gave up" 경고). 맞으면 clip → controller → 프리팹 순서로 만들거나 갱신하고 `[PXA] … applied` 로그 |
| 프리팹 | 처음에는 preview 씬에서 만든다 (열린 씬을 건드리지 않음). root(`Animator`, `PxaSceneParallax`) → 요소 `<id>`(패럴랙스 대상, 위치 0) → `sprite`(SpriteRenderer, 왼쪽 위 pivot, 위치 = ((x − W/2)/ppu, (H/2 − y)/ppu), `sortingOrder` = order × 10). 새 렌더러에만 Sprite-Unlit-Default |
| clip | `<id>__loop.anim` 하나: 애니메이션 요소마다 `<id>/sprite`의 sprite PPtr 커브, 셀 위치가 바뀌는 요소는 계단 localPosition 커브, 마지막 키 (N−1)/fps, Loop Time 켬. 쓴 바인딩 경로는 importer userData에 기록 |
| 찾기 | 라벨 `pxa`, `pxa.scene.<id>`, `pxa.part.{prefab,loop,controller}`. 옮긴 에셋도 라벨로 찾아 제자리 갱신. 정규 경로에 다른 파일이 있으면 경고하고 만들지 않음 |
| 메뉴 | Assets > PXA > Reimport PXA Scenes (모든 장면 manifest에 Sync) |

### 11.2 재생성 시 유지되는 것 / 아닌 것

| 유지 | 덮어씀 |
|---|---|
| 프리팹·clip·controller·텍스처 GUID, 스프라이트 fileID (이름 기반 id) | 요소 `sprite`의 sprite, sortingOrder, localPosition |
| 이름으로 찾은 요소 오브젝트와 컴포넌트의 fileID → 씬 인스턴스·오버라이드 참조 | clip에서 PXA가 쓴 커브 (기록된 경로의 sprite·위치 커브) |
| 사용자가 붙인 오브젝트·컴포넌트, root transform, 정렬 레이어, 머티리얼, 렌더러의 다른 설정 | — |
| controller (처음 한 번 만들고 그대로 둔다. 재생하는 clip은 GUID가 같은 채로 갱신된다) | — |
| `PxaSceneParallax`의 카메라·원점·스냅 설정, PXA가 쓰지 않은 clip 커브 | 패럴랙스 표 (ppu, 요소, 값) |
| 사라진 요소: 비활성화만 (삭제하지 않음, 경고) | 요소 오브젝트 위치 (0으로, 런타임에 패럴랙스가 움직임) |

유지되지 않는 것: 요소 id 이름이 바뀌면 새 오브젝트가 생긴다 (옛 것은 비활성). 요소 `sprite` 자식을 지우면 다시
만들어지고 fileID가 바뀐다. 잘못된 manifest·손으로 고친 PNG는 프리팹을 그대로 둔다 (경고).

### 11.3 확인 (테스트 프로젝트, 2026-12-07)

- 항구 장면 `pxa build harbour` → `Assets/Art/PXA/harbour/` (텍스처 19, 프리팹, clip, controller). 새 씬
  `Assets/__PxaScene__/Harbour.unity`: Pixel Perfect Camera (Assets PPU 32, 기준 640×360), 1920×1080 Game view = 3배.
- 플레이 모드 Game view 스크린샷을 3×3 블록 가운데로 줄여 비교: Node 재조립과 **바이트 동일** (프레임 0), 엔진과
  0.860 % px 다름 (>8: 0.006 %, 최대 75) = 분해 자체의 오차. 기본 카메라(HDR·MSAA 켬)에서는 1 단위 차이가 14.5 % px에
  생겼다 (중간 버퍼의 반올림으로 보이며, 둘 중 무엇 때문인지는 나누지 않았다). HDR·MSAA를 끈 카메라를 권한다.
- 스펙 변경(바퀴 influence.min 6→7, smoke1 parallax) → 재빌드 → 되돌린 재빌드: 프리팹·clip·controller·텍스처 GUID,
  `nameFileIdTable`, 프리팹 오브젝트 fileID 99개 해시, 씬의 프리팹 참조 12개 모두 그대로.
- EditMode 82/82 (장면 10개 추가). Console 오류 0, 경고는 음성 테스트가 의도한 `[PXA]` 경고뿐.
- gap: 플레이 중 카메라를 움직인 패럴랙스 화면 비교는 하지 않았다 (오프셋 수식은 EditMode 테스트). Linear 색공간
  프로젝트에서만 확인. 병렬 Import 작업자 프로세스 미확인 (§10.4와 같음).

### 11.4 M3 2부 (2026-12-07): 정적 배경·소품·workshop

| 항목 | 동작 / 확인 |
|---|---|
| 정적 배경 | 애니메이션 요소가 없으면 clip·controller를 만들지 않고, root에 Animator를 붙이지 않는다. 애니메이션 장면이 정적으로 바뀌면 PXA controller를 쓰던 Animator를 지우고 옛 clip·controller는 남긴 채 경고 (사용자 controller면 그대로). `PxaSceneParallax`는 붙는다. EditMode `StaticBackground_HasNoClipNorAnimator`, `AnimatedScene_BecomingStatic_LosesItsAnimator`. 테스트 프로젝트 `backdrop.prefab`: Animator 0, clip·controller 없음 |
| 소품 | `pxa-sheet` manifest라 시트 Import 그대로: `barrel`·`crate`·`bollard` idle 1장, `lamp` flicker 8, `sign` swing 12, `plant` sway 16. 스프라이트 이름 `<id>__<anim>__<k>`, `nameFileIdTable` 기록, 애니메이션마다 `.anim` |
| workshop | `Assets/Art/PXA/workshop/` (텍스처 19, 프리팹, clip, controller). 새 씬 `Assets/__PxaScene__/Workshop.unity`: Pixel Perfect Camera (PPU 32, 기준 640×360, 1920×1080 = 3배), 직교 크기 5.625, 배경 검정 |
| 패럴랙스 | 플레이 모드에서 카메라 x = 0, +1, +2, −2 단위 (0, 32, 64, −64 px) 캡처. px마다 카메라 0 캡처와 레이어 계수 이동(−p·d)으로 맞춰 봄: 방 (p 1) 83–91 %, 하늘 0.05·도시 0.25·앞 프레임 1.1이 나머지. 새로 드러난 가장자리 띠와 애니메이션 상자를 빼면 맞지 않는 px 1.2–1.5 % = 모두 가림 해제(창틀 뒤 하늘, 앞 의자·서까래 뒤 방). 레이어 사이 이음매 없음. 근거 `spikes/m3/data/workshop_parallax.txt`, `spikes/m3/previews/workshop_unity_parallax.png` |
| gap | 장면을 뷰 크기로 굽기 때문에 ±64 px에서 움직인 쪽 가장자리에 하늘 레이어(맨 끝 2–3열은 검정)가 드러난다. 가로 스크롤 배경은 더 넓게 구워야 한다. 플레이 모드에서는 MCP로 카메라를 옮길 수 없어 `useStartAsOrigin` 끄고 원점 0에서 카메라를 옮긴 뒤 플레이 (씬에는 원래 값으로 저장) |

EditMode 84/84 (장면 12개). Console 오류 0, 경고는 음성 테스트가 의도한 `[PXA]` 경고뿐.

### 11.5 M3 3부 (2026-12-07): 스크롤 장면

| 항목 | 동작 / 확인 |
|---|---|
| manifest | `size` = 굽기 폭(backdrop 994×360), `view` [640, 360], `scroll` {x 320}. 파서는 `view`·`scroll`을 무시하고 `size`로 중심 배치한다 (코드 변경 없음) |
| 확인 | 새 씬 `HarbourProps.unity`에 backdrop 프리팹을 잠시 놓고 (저장 전 삭제) 카메라 배경을 자홍색으로, `useStartAsOrigin` 끄고 원점 0. 카메라 x = −5, +5 유닛(∓160 px, 선언 끝): 빈 곳 없음, 장면 미리보기 `build/backdrop.scroll.png`와 같은 그림. x = 8 유닛(256 px, 선언 밖): 오른쪽에 자홍색 띠와 레이어 끝이 보인다 (음성 대조). `spikes/m3/previews/backdrop_scroll_unity.png` (왼쪽부터 −160, +160, +256). 리뷰 수정(길·풀 구도를 넓은 굽기의 가운데로) 뒤 다시 굽고 다시 찍음. 씬에는 남기지 않음 |

### 11.6 M3 3부: 항구 + 소품 데모 씬

`Assets/__PxaScene__/HarbourProps.unity` (새 씬): Main Camera (직교 5.625, PPU 32, 640×360, 배경 검정), harbour 프리팹,
`props` 아래 `barrel` (−5.3125, −3.75), `crate` (−4.3125, −3.8125), `bollard` (4.6875, −3.5): 시트의 idle 스프라이트를 쓰는
SpriteRenderer, 발 pivot이 부두 바닥 y ≈ 300 px에 닿게.

| 확인 | 결과 |
|---|---|
| 정렬 | 장면 요소 sortingOrder = 순서 × 10 (surface_front 160, wheel_light 170, fore 180). 소품 165–166: 부두·바퀴 앞, 앞 기둥(fore) 뒤. 맞음 |
| 조명 방향 | 항구 스타일 `light` [−0.8, −0.6] = 왼쪽 위. 통·상자·계류주의 밝은 면이 왼쪽 위, 장면의 지는 해(왼쪽 언덕 뒤)와 같은 쪽. 맞음 |
| 차이 1 | 소품은 고정 key 조명(sheetEnv)이라 해질녘 등불 웅덩이·색 grade를 받지 않는다: 상자·계류주 밧줄이 부두보다 조금 밝고 덜 붉다 |
| 차이 2 | 소품은 1 px 어두운 외곽선이 있고 장면 요소는 없다 |
| 차이 3 | 접지 그림자가 없어 살짝 떠 보인다 |

차이 1–3은 고치지 않았다 (선택지: 소품에 장면 스타일의 ambient·warm 값 맞추기 / 소품 접지 그림자 스프라이트 / Unity 2D
Light. 사용자 결정 대기). 미리보기 `spikes/m3/previews/harbour_props_unity.png`.
→ 4부에서 해결 (§11.7).

### 11.7 M3 4부 (2026-12-07): 장면 빛으로 굽은 소품

조정자 권장안대로 차이 1–3과 크기를 고쳤다 (`05` §14.4). 통·상자·계류주를 `light.from: "harbour"`, 서는 자리 `light.at`,
`height`(0.95 / 0.8 / 0.8 m), `shadow: { mode: "sprite" }`로 다시 굽고, 항구 `scale.figure` 64 px에 맞춰 1.25–1.4배 키웠다
(그린 높이 36 / 30 / 29 px, 게이트 `scale` 통과).

| 항목 | 결과 |
|---|---|
| 빛 | 장면 env·팔레트·등불. 통·상자는 가로등 불빛을 오른쪽에서 받고, 계류주는 방앗간 문 등불 아래. 외곽선 없음 |
| 밝기 보정 | 처음 셀 크기 페이지에서는 같은 자갈 albedo가 장면 바닥보다 약 1.7배 밝았다. 원인은 occ: 장면의 단단한 면(occ 255)은 등불이 가까운 쪽만 받는다. 모듈이 `occ: api.occ`로 칠하자 바닥과 같은 밝기. 장면 크기 프레임으로 렌더하는 것은 단위·fog·감쇠를 맞추려고 그대로 둔다 |
| 그림자 | `<id>__shadow` 스프라이트 (over, 가장 어두운 팔레트 색, 알파 0.6 / 0.3). 씬: 소품 오브젝트에 `SortingGroup` (order 165: surface_front 160과 wheel_light 170 사이), 소품 SpriteRenderer order 1, 자식 `shadow` order 0 → 그룹 안에서 늘 소품 아래 |
| 배치 | 위치 = ((at.x − 320)/32, (180 − at.y)/32): 통 (−6.375, −3.8125), 상자 (−5.0625, −3.875), 계류주 (4.6875, −3.625). 스프라이트 id(fileID)는 그대로라 기존 참조가 유지됐다 |
| 계류주 | 처음 회색 쇠·밝은 밧줄이 등불에 바래 흐릿했다 → 검게 칠한 주철, 타르 밧줄로 어둡게 |
| 검증 | EditMode 84/84 (C# 변경 없음), Console `[PXA]` 오류 0 (테스트의 의도된 경고만), 씬 저장 |

전후 비교 `spikes/m3/previews/harbour_props_before_after.png` (위: 전체 전·후, 가운데: 통·상자 3배, 아래: 계류주 3배).
남은 차이: 소품은 바닥 GI와 장면 물체의 그림자를 받지 않는다. 굽힌 빛이라 `at`에서만 맞는다.

## 12. 재생성 회귀 자동화 (M4, 2026-12-07)

`tools/unity-regress.mjs` (Node ≥ 22, 의존성 없음) + `tools/unity-regress/` (Unity 쪽 테스트, 실행 때만 복사본에 주입).

| 단계 | 내용 |
|---|---|
| 복사 | 원본 프로젝트는 건드리지 않는다 (Editor가 열려 있으면 `Temp/UnityLockfile`, batchmode로 열 수 없음). `Assets/`·`Packages/`·`ProjectSettings/`와 pxa 워크스페이스(`build/`·`.pxa/cache` 제외)를 `<scratch>/project`로 복사. 복사본에서만 `com.pixelcoreunity.pxa`를 이 저장소 패키지의 절대 `file:` 경로로 바꾸고 git 패키지(MCP 브리지 등)를 뺀다 (`--keep-git-packages`). `Library/`는 다음 실행을 위해 남긴다 (`--clean`) |
| 가드 (리뷰 반영) | 복사본과 원본이 어느 쪽으로든 겹치면 거부 (realpath, Windows 대소문자 무시), 워크스페이스는 프로젝트 안 폴더 (Assets·Packages·ProjectSettings·Library·Temp 밖), 삭제는 복사본 안에서만, 기존 `<scratch>/project`는 표식 `.pxa-regress-copy`가 있을 때만 재사용, 워크스페이스 출력 폴더가 복사본 `Assets/` 안 |
| Editor | `--unity`, `PXA_UNITY`, 또는 `ProjectSettings/ProjectVersion.txt`의 버전을 Unity Hub 표준 폴더(Windows Program Files, Hub 보조 설치 경로, macOS, Linux)에서 찾는다 |
| Baseline (batchmode EditMode) | 생성 스프라이트 `guid:fileID`, png·anim·prefab·controller GUID, importer userData, 파일 sha, 씬·프리팹·controller·clip YAML의 출력 참조 전부를 `state.json`에 기록. 사용자 추가물: 첫 시트 clip에 PPtr 커브 + float 커브, `User.controller`, `Regress.unity` (SpriteRenderer + Animator, 장면 프리팹 인스턴스 + 자식 `UserMarker`) |
| 스펙 변경 + 빌드 | 캐릭터: `top` 램프를 스타일의 다른 램프로, 첫 애니메이션 fps + 2. 스크롤 장면: `scroll.x` − 32. 소품: 높이 + 2 px. `pxa build`가 `updated`여야 하고, 한 번 더 빌드하면 `up to date` |
| Verify | fileID·GUID 불변, 바뀐 PNG의 새 userData 적용, 깨진 참조 0 (참조 수 감소 없음), 사용자 커브·PXA 커브 공존, 씬 SpriteRenderer 스프라이트·Animator clip 유지, 프리팹 인스턴스 연결·`UserMarker` 유지, `[PXA]` 오류 0 |

실측 (테스트 프로젝트, hero + backdrop, Unity 6000.3.5f2, Windows):

| 실행 | 복사 | Baseline | 빌드 | Verify | 합계 | 결과 |
|---|---|---|---|---|---|---|
| 첫 실행 (Library 임포트) | 5.0 s | 264.0 s | 8.4 s | 36.8 s | 314.5 s | PASS, 미해결 참조 4개가 전후 같음 → 프리팹 인스턴스의 `{fileID: 100100000}` 해석 누락, 테스트 수정 |
| 수정 후 | 5.6 s | 35.1 s | 7.2 s | 32.5 s | 80.7 s | PASS: 스프라이트 1990 fileID 유지, 생성 에셋 182 GUID 유지, 바뀐 텍스처 7개 적용, 참조 5776개 미해결 0 |
| `--negative` 대조 (idle → idlex 이름 변경) | 5.1 s | 35.6 s | 7.1 s | 32.7 s | 80.8 s | Verify가 깨진 참조(사라진 스프라이트 18개를 가리키는 idle clip 3개, Showcase·Smoke 씬)를 잡아 실패 → 대조 PASS |

반투명 그림자 fixture: `Tests/Editor/PxaPropShadowTests.cs` + `Fixtures~/barrel.{png,pxa.json}` (애니메이션 없는 `barrel__shadow`
스프라이트, 부분 알파). 스프라이트 2개·fileID·rect·pivot 일치·clip 1개, 임포트된 텍스처의 그림자 영역 알파가 PNG와
같고 부분 알파 값이 2종 이상인지 확인. EditMode 86/86 (MCP, 166 s), Console 오류 0.

남은 일: 회귀 실행은 수동 (CI 없음), 첫 실행은 프로젝트 전체 임포트로 수 분.

## 13. 장면 빛·글로우 (M5, 2026-12-08, D-28)

계약: 05 §13.6. 코드: `Editor/PxaSceneImport.cs` (`ReconcileLights`), `Editor/PxaSceneManifest.cs` (`lights`·`glow`·`halo`),
`Editor/PxaGlowBloom.cs`, `Runtime/PxaSceneLights.cs`, `Runtime/PxaSceneLight.cs`, `Runtime/Shaders/PxaSpriteGlow.shader` +
`Runtime/Materials/PxaSpriteGlow.mat`, `PxaSceneParallax.Layer.rest`. 테스트: `Tests/Editor/PxaSceneLightsTests.cs`
(fixture `Fixtures~/scene_lit/` = Node 테스트 `scene-lights.test.mjs`가 쓰는 합성 yard + 빛 2개).

### 13.1 동작

| 대상 | 내용 |
|---|---|
| `Lights` (root 자식) | `PxaSceneLights` 하나. 이름 `Lights`는 요소 id(소문자 규칙)와 겹치지 않는다. 마지막 형제로 둔다 |
| `Lights/<id>` | `PxaSceneLight`. 위치 = 장면 px → 로컬((x − W/2)/ppu, (H/2 − y)/ppu). 패럴랙스 표에 `Lights/<id>` 항목(밴드의 parallax, `rest` = 그 위치)으로 들어가 밴드와 같이 움직인다. 기존 항목은 `rest` = 0이라 동작이 같다 |
| Light2D | 기본 렌더러가 `Renderer2DData`일 때만 Point Light2D를 한 번 붙인다 (`m_Light2DAdded`, 지우면 다시 붙이지 않음). PXA가 쓰는 것: 색(sRGB), 세기(엔진 세기 1:1), 바깥 반경 = radius/ppu, **enabled = false**. 런타임 `PxaSceneLights.light2D`가 켜야 켜진다 |
| 글로우 | 요소 아래 `glow` / `glow__<빛>` SpriteRenderer, 머티리얼 `PXA/Sprite Glow` (Blend One One, clip α < 0.5, rgb × _Color × _Intensity, URP include 없음 → 2D·Universal·내장 파이프라인), sortingOrder = order × 10 + 1, **enabled = false** |
| clip | 루프 중 바뀌는 빛: `Lights/<id>`의 `PxaSceneLight.m_ClipOn`·`m_ClipIntensity` 계단 커브. 빛만 바뀌는 정적 장면도 clip·Animator를 만든다. 자리가 바뀌는 빛은 첫 프레임 자리에 두고 경고 |
| 사라짐 | manifest에서 빠진 빛·글로우는 비활성 (삭제 없음). `lights` 없는 manifest = `Lights`와 모든 글로우 비활성 |
| 런타임 | `PxaSceneLights.LateUpdate` (편집 모드 실행 없음 → 프리팹 오버라이드 없음): 빛마다 계수 = lightsOn × on × 장면 배율 × 빛 배율 × clip 비율 × 깜빡임(Perlin, id의 FNV-1a 시드). 글로우 = MaterialPropertyBlock `_Intensity` = glowIntensity(기본 4) × 계수. `glow` Auto = 카메라 allowHDR && URP supportsHDR && 카메라 Post Processing && 볼륨 스택의 Bloom 활성 (Bloom 없이 글로우만 켜지면 발광 px만 하얗게 뜬다). 끄면 글로우 숨김·Light2D 끔 |
| Bloom | Assets > Create > PXA > Glow Bloom Profile: VolumeProfile + Bloom(threshold 1.5 감마, intensity 1, scatter 0.7, HQ). 선택한 폴더, 없으면 PXA 출력 폴더(라벨 `pxa` 에셋 폴더의 상위). ProjectSettings·파이프라인 자산은 바꾸지 않는다. URP는 선형 임계 t = GammaToLinear(1.5) ≈ 2.54, knee t/2 → 1.0 이하 px의 기여 0 |
| 소유 판별 (리뷰 반영) | `Lights`는 `PxaSceneLights`가 있을 때만 PXA 것, 글로우 렌더러는 빛 목록에 있거나 PXA 글로우 머티리얼일 때만. 같은 이름의 사용자 객체는 건드리지 않고 경고 (lights 없는 장면도 마찬가지) |
| 비 2D 렌더러 | Light2D 없음, 세션당 한 번 Console 안내. 글로우·위치·API는 같다 |

### 13.2 확인 (테스트 프로젝트, Unity 6000.3.5f2, URP 17.3 2D Renderer, 2026-12-08)

- 렌더러 확인: `UniversalRP.asset` → `Renderer2D.asset` (2D Renderer), 파이프라인 supportsHDR 켬. 바꾼 설정 없음.
- 워크스페이스 `ArtSource/pxa`의 harbour·workshop에 `lights` → `pxa build` (30 fps, gates 10/10) → Import:
  harbour 빛 3·글로우 3, workshop 빛 8·글로우 7 (`[PXA] … applied (…, 3 lights, 3 glow (Light2D))`).
- 빛 끔 = 지금 모습: `Harbour.unity` (HDR 끔) 프레임 0 캡처가 CLI 재조립 프레임 0과 **0 px 차이**. 같은 장면을 HDR 켬 +
  Bloom 프로필로 보면 76 % px가 최대 1단위 다르다 (D-27).
- 검증 씬 `Assets/__PxaScene__/HarbourLights.unity` (Harbour 복사 + 카메라 HDR·Post Processing + Global Volume):
  재생 중 빛 켬 vs 끔 차이는 램프 유리·벽등(door)·마을 창 주변에 모이고, 발광체에서 40 px 넘게 떨어진 곳은 최대
  5/255 (램프 bloom 꼬리). 하늘·바다 자체는 빛나지 않는다. 깜빡임(램프 flicker 0.9)은 램프 주변만 바꾼다.
  `spikes/m5/previews/harbour_lights_off_on.png` (위 끔, 아래 켬), `harbour_lights_crops.png` (열: 램프, 벽등, 마을 창
  두 곳 × 3배; 행: 끔 / 켬 / 깜빡임 / |켬 − 끔| × 4), `harbour_lights_flicker.png`.
- 발견·수정: 처음에는 Light2D를 켠 채 붙였더니 `HarbourProps.unity`의 소품(Sprite-Lit-Default)이 Global Light 2D가
  없어 어둡게 주황으로 물들었다. Light2D를 프리팹에서 끄고 `light2D` 런타임 옵트인으로 바꿔 원래 모습으로 돌아왔다.
- 캡처 방법: 카메라 직접 렌더(MCP `camera` 지정) 경로에는 Bloom이 빠졌다. 게임 뷰 캡처는 Bloom이 있지만 Light2D 기즈모
  아이콘이 찍혀서, 스크린샷용으로만 씬 인스턴스에서 Light2D를 잠시 지우고(저장 안 함) 찍었다.
- EditMode 95/95 (빛 테스트 9개: 파싱, 같은 이름 사용자 객체 보존, 생성·위치·패럴랙스, clip 커브, 재생성 fileID·사용자 설정 유지, 사라진 빛 비활성·복귀,
  lights 끔, 비 2D 렌더러, 런타임 켜기·배율·깜빡임, Bloom 프로필), Console 오류 0.

남은 일: 2D 조명을 받는 캐릭터와 함께 본 Light2D 모습(미세조정 `light2DScale`, Global Light 2D 구성)은 확인하지 않음,
움직이는 빛의 위치 애니메이션 없음, workshop 스크린샷 없음, 재생성 회귀 실행기(`tools/unity-regress.mjs`)는 이번에 돌리지 못함 (WORK_LOG).
