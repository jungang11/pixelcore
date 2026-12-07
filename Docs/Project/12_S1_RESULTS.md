# 12. S1 결과: Unity 스프라이트 참조 유지 스파이크

- 작성일: 2026-12-07 · 상태: **완료 (판정 U1, 필수 수정 2건)**
- 범위: `06` §1 S1 표, §8 S1(보완), `07` §2–§4. 수작업 fixture(PNG + `.pxa.json`)만 사용하고 pixelcore CLI는 쓰지 않았다.
- 스파이크 소스: `Docs/Project/spikes/s1/` (`gen-fixtures.mjs`, `unity/com.pxa.spike/`, `unity/PxaSpikeDriver/`). 일회성 코드이며 M2 구현의 기준이 아니다.

## 1. 핵심 결과

| 항목 | 결과 |
|---|---|
| 참조 유지 (프리팹·UI Image·씬·clip·Animator) | 픽셀 변경, 배치 변경, 프레임 추가, 이동·이름 변경, Library 재구축, 패키지 제거에서 **GUID와 localFileID 모두 불변** |
| 프레임 삭제 | 삭제한 프레임을 직접 참조하던 씬 오브젝트 1개만 Missing. 다시 추가하면 **같은 fileID로 자동 복구** |
| fileID 결정 방식 | `localFileID == .meta internalID == (long)spriteID.GetHashCode()`. manifest `id`가 결정적이면 .meta가 없어도 같은 fileID가 나온다 (k) |
| .meta 저장 | `OnPreprocessTexture`에서 `Apply()`한 rect·spriteID·internalID·nameFileIdTable이 .meta에 저장됨 |
| 실패·주의 | (1) **이동·이름 변경 후** manifest만 바꾸면 PNG가 재Import되지 않음 (경로·GUID 의존 모두). (2) clip 위치를 PNG 경로에서 유도하면 이동 후 **clip이 중복 생성**되고 기존 clip(Animator가 참조)은 더 이상 갱신되지 않음 |
| 판정 | **U1 유지.** 실패 2건은 postprocessor 구현으로 해결되며 ScriptedImporter가 필요한 근거가 아니다 (§6) |

## 2. 환경과 방법

| 항목 | 값 |
|---|---|
| Unity | 6000.3.5f2, batchmode `-nographics` (Unity MCP 미사용) |
| 템플릿 | `com.unity.template.2d-cross-platform` 6.1.2 (Universal 2D) |
| 패키지 | `com.unity.2d.sprite` 1.0.0, URP 17.3.0, `com.unity.test-framework` 1.6.0, `com.unity.ugui` 2.0.0 |
| 라이선스 | 로그에 `Access token is unavailable` 경고가 있으나 batchmode 실행은 정상 |
| 샌드박스 위치 | **계획과 다름**: 계획 위치(`<개인 작업 폴더>/pixelcore-unity-sandbox`)의 드라이브 여유 공간이 약 7 MB여서 템플릿 압축 해제가 "디스크 공간 부족"으로 실패했다. 시스템 드라이브의 세션 임시 폴더에 만들었다. 계획 위치에는 실패 시 생긴 빈 폴더(Logs/, Temp/UnityLockfile)가 남아 있다 (삭제는 승인 필요) |
| 스파이크 패키지 | embedded package `Packages/com.pxa.spike` (Editor 전용 asmdef, `Unity.2D.Sprite.Editor` 참조) |
| 드라이버 | 별도 asmdef `PxaSpikeDriver` (스파이크 패키지를 참조하지 않으므로 h에서도 동작). `-executeMethod`로 시나리오마다 Editor를 새로 실행한다 (= 매번 에디터 재시작) |
| fixture | 시트 `hero`, 셀 16×16, padding 1, PPU 16, `idle`/`walk` 각 4프레임. 셀마다 단색과 프레임 번호 점. manifest는 `05` §5 형식이고 `id = md5("pxa/hero/"+name)` |
| 판정 근거 | 시나리오마다 스냅샷 기록: 스프라이트별 (이름, localFileID, rect, pivot, 데이터 공급자 spriteID, .meta internalID), 프리팹·씬·controller·.anim YAML의 `{fileID, guid}`를 현재 스프라이트로 역해석, 로드한 객체의 참조 (None과 Missing 구분: `objectReferenceInstanceIDValue ≠ 0`이면서 값이 null이면 Missing) |

참조 구성: `HeroPrefab`(SpriteRenderer=`idle__1` + Animator→`hero.controller`{idle, walk}), `HeroUI` 프리팹(Image=`walk__2`), `S1Scene`(SR=`idle__0`, SR=`walk__3`, Canvas/Image=`idle__3`, HeroPrefab 인스턴스), clip `hero__idle.anim`, `hero__walk.anim`.

좌표 변환 확인 (`05` §5.3): v1 `idle__0` manifest rect [1,1,16,16], texH 35 → Unity rect y = 35−1−16 = **18** (실측 18). pivot [8,14] → (0.5, 0.125), 스프라이트 pivot 픽셀 (8, 2) (실측 일치).

## 3. 시나리오 결과 (a–j)

> 기호는 이번 지시서 기준이다. `06` S1 표의 기호와 다르다 (§7 매핑).
> 텍스처 GUID `6ce2e7be…0e72`는 전 시나리오에서 불변. localFileID 기준값 (v1): `idle__0`=1763366357, `idle__1`=1603405254, `idle__2`=−186880164, `idle__3`=−1545335107, `walk__0`=1708414255, `walk__1`=−939581263, `walk__2`=−894190026, `walk__3`=878419996. 추가된 `idle__4`=−401518022.

| # | 변경 | 결과 | 근거 (전후 ID) |
|---|---|---|---|
| a | 픽셀만 변경 | **PASS** | 8개 localFileID와 rect 동일, userData의 sha만 바뀜. YAML 참조 Missing 0, 로드 참조 모두 원래 이름 |
| b | 행 순서 교체 + 열 역순 (모든 셀 이동) | **PASS** | rect 전부 변경 (예: `idle__0` 1,18 → 52,1), localFileID 8개 동일. Missing 0. clip 키 순서는 이름 기준으로 유지 |
| c | 프레임 추가 (`idle__4`) | **PASS** | 기존 8개 ID 동일, 신규 −401518022. idle clip 키 5→6 (같은 .anim GUID `f075e5fc…`) |
| d | 프레임 삭제 (`walk__3`) | **PASS (의도한 삭제)** | 씬 `SR_walk3`만 Missing: YAML에는 `{fileID: 878419996, guid: 6ce2…}`가 그대로 남고, 로드하면 `MISSING(instanceID≠0)` (Inspector 표기 "Missing (Sprite)"). walk clip은 3프레임으로 재작성되어 Missing 없음. 다른 참조 영향 없음. **d2**: 같은 이름을 다시 추가하면 fileID 878419996으로 복귀하고 씬 참조가 자동 복구됨 |
| e | `AssetDatabase.MoveAsset`으로 png+json을 다른 폴더·이름으로 이동 | **참조 PASS / clip 위치 FAIL** | 텍스처 GUID와 localFileID 9개 동일, Missing 0. 하지만 이후 재Import에서 clip 빌더가 새 폴더에 `hero__idle.anim`(새 GUID `c4bd5506…`)을 **새로 만들었다**. Animator는 기존 clip(`f075e5fc…`)을 계속 참조하므로 그 clip은 갱신되지 않는다 (§5 필수 수정 2) |
| f | `OnPreprocessTexture` 데이터 공급자 기록의 .meta 저장 | **PASS** | .meta `spriteSheet.sprites[]`에 name·rect·`alignment: 9`·pivot·`spriteID`·`internalID`, `nameFileIdTable`, `spriteMode: 2`, `spriteMeshType: 0`(FullRect), `filterMode: 0`, `alphaIsTransparency: 1`, `userData`가 저장됨 |
| g | `Library/` 삭제 후 재실행 | **PASS** | .meta 바이트 동일 (`cmp`), 9개 ID 동일, Missing 0, 모든 참조 로드 정상. Import 1회, clip 재작성 |
| h | 스파이크 패키지 제거 후 재Import (ForceUpdate) | **PASS** | 컴파일 오류 없음, .meta 바이트 동일, Sprite/Multiple/Point/비압축 유지, 9개 ID 동일, Missing 0. 패키지 제거로 postprocessor 구성이 바뀌어 PNG가 1회 자동 재Import됨 (artifact id 동일). **U1의 핵심 근거 확보** |
| i | manifest만 변경 → PNG 재Import (`DependsOnSourceAsset`) | **조건부 PASS** | 이동하지 않은 상태: i2 (pivot 14→13: 스프라이트 pivot 8,1→8,3), i4, i6에서 PNG 재Import됨. **이동 직후 FAIL**: i(경로 의존), i3(GUID 의존)에서 json만 Import되고 PNG는 재Import되지 않음. 이동 후 독립 ForceUpdate 재Import로 의존을 다시 등록하면 동작 (i4). 이동 콜백 안에서 재Import한 e3 뒤의 i5는 **원인 미확인 FAIL** (PNG 미Import, .meta pivot 유지). 그 뒤 i6은 정상 |
| j | PNG만 먼저 갱신, manifest는 나중 | **PASS** | 1단계: `[PXA] stale manifest … keeping previous sprite rects` (Log 레벨), 오류·경고 0, ID와 rect 유지, clip 빌더 건너뜀. 2단계: manifest를 쓰면 의존성으로 PNG가 재Import되어 적용됨 (pivot 13→15) |
| k (추가) | .meta 없이 같은 png+json을 새 폴더에 복사 (새 텍스처 GUID) | **PASS** | 9개 localFileID 모두 원본과 동일 → fileID는 spriteID에서 결정적으로 나온다 |

Console: 모든 실행에서 PXA 관련 Error·Warning은 0이다. g 실행에서만 `com.unity.2d.tooling` 패키지 파일의 `DirectoryNotFoundException`이 있었는데, 깊은 임시 경로 때문에 Windows 260자 경로 제한을 넘은 것으로 PXA와 무관하다.

## 4. API 확인 결과

| 항목 | 결과 |
|---|---|
| `ISpriteNameFileIdDataProvider` | 6000.3.5f2 + `com.unity.2d.sprite` 1.0.0에서 TextureImporter 공급자의 `GetDataProvider<ISpriteNameFileIdDataProvider>()`가 non-null을 반환한다 |
| `Apply()`와 nameFileIdTable | 패키지 소스(`TextureImporterDataProvider.cs`) 확인: `Apply()`는 Init 시점에 읽은 표를 그대로 다시 쓴다. 새 스프라이트를 표에 넣으려면 `SetSpriteRects` **다음에** `SetNameFileIdPairs`를 호출해야 한다. 스파이크는 삭제된 이름도 표에 남겨 두었다 (d의 .meta에 `walk__3` 유지) |
| internalID 결정 규칙 (소스 + 실측) | 새 SpriteRect: `internalID = spriteID.GetHashCode()` (32비트 값을 long으로). 같은 spriteID가 이미 있으면 기존 internalID를 유지한다. 그 다음으로 nameFileIdTable에서 **이름**으로 찾아 재사용한다 |
| spriteID ↔ localFileID | 모든 스냅샷에서 `TryGetGUIDAndLocalFileIdentifier`의 localFileID = .meta internalID. 참조 YAML 형식은 `{fileID: <internalID>, guid: <png GUID>, type: 3}`. **참조는 internalID로 연결되고, spriteID가 internalID를 결정한다** |
| clip 교체 | `AnimationUtility.SetObjectReferenceCurve`로 기존 .anim에서 커브만 교체하면 GUID가 유지된다 (a–d에서 `f075e5fc…`, `41354df6…` 불변) |
| `DependsOnSourceAsset` | path와 GUID 오버로드 모두 manifest만 바뀐 경우에 동작한다. 의존성은 마지막 Import 시점의 것이며, `MoveAsset`은 PNG를 재Import하지 않으므로 이동 후에는 의존이 갱신되지 않는다 |

## 5. M2 필수 수정 (U1 범위)

1. **재Import 보장을 2중으로 한다.** `DependsOnSourceAsset`을 유지하고, 다음을 "대비책"이 아닌 **필수**로 둔다. `OnPostprocessAllAssets`에서 Import되었거나 이동된 `.pxa.json`과 이동된 PNG가 있으면, manifest 내용 키(texture.sha256 + sprites + animations의 해시)와 `importer.userData`를 비교한다. 다르면 `ImportAsset(png, ForceUpdate)`를 호출한다. 재진입은 같은 키로 막는다.
2. **clip을 경로로 찾지 않는다.** 기존 clip은 에셋 라벨(예: `pxa:<assetId>/<anim>`, .meta에 저장되므로 이동해도 유지) 또는 `userData`에 기록한 clip GUID로 찾는다. 찾지 못할 때만 PNG 옆에 새로 만든다. 내용이 같으면 다시 쓰지 않는다 (g에서 Library를 재구축할 때도 clip이 재작성되어 VCS 잡음이 생길 수 있다. 미검증).
3. (권장) 한 텍스처 안에서 internalID 중복 검사 (32비트 해시이므로 충돌은 이론상 가능). 충돌하면 Import 오류를 내고 CLI가 이름을 바꾸게 한다.

## 6. 판정: **U1**

| 옵션 | 평가 |
|---|---|
| **U1** (TextureImporter + AssetPostprocessor + 표준 .anim) | 하드 요건 (참조 유지, .meta 저장, Library 재구축, 패키지 제거 후 유지, 삭제만 Missing) 전부 PASS. 실패 2건(이동 후 의존 갱신, clip 위치)은 §5 구현으로 해결된다 → **채택** |
| U1+ (clip을 `.pxa.json` ScriptedImporter의 서브에셋으로) | clip 위치 문제는 사라지지만 패키지를 제거하면 clip이 사라져 h 요건과 충돌한다. 사용자가 clip을 편집할 수도 없다 → 불필요 |
| U2 (전부 ScriptedImporter) | 표준 경로가 하드 요건을 모두 만족하므로 근거 없음 (`06` §8 조건 미충족) |

## 7. `05`·`07` 등 문서 반영 사항 (구체)

| 문서 | 위치 | 변경 |
|---|---|---|
| `05` | §5.1 `id` 항목 | "M2 스파이크로 확인한다"를 다음 확정 내용으로 교체: Unity internalID = `spriteID.GetHashCode()` → localFileID. 이름과 id를 고정하면 Library 삭제·.meta 재생성 후에도 fileID가 같다 (S1 a–h, k). 스프라이트 이름 변경 = 새 fileID (기존 참조 Missing). 이것을 계약으로 명시 |
| `05` | §5.1 | ".meta를 반드시 VCS에 커밋한다 (internalID·nameFileIdTable의 보존 위치)" 추가 |
| `07` | §3 1차 대응 | `[I]` 제거. "DependsOnSourceAsset은 manifest만 바뀐 경우에 동작함 (S1-i,j). 단 이동·이름 변경 후에는 갱신되지 않음"으로 수정. **대비책 문단을 필수 문단으로 승격** (§5-1), 이동 처리 추가 |
| `07` | §3 | 호출 순서 명시: `SetSpriteRects` → `SetNameFileIdPairs`(삭제된 이름 유지) → `Apply()` |
| `07` | §4 | "기존 `.anim`이 있으면" 다음에 "라벨 또는 userData GUID로 찾는다 (경로 유도 금지, S1-e)" 추가 |
| `07` | §1 | 샌드박스는 짧은 경로에 둔다 (깊은 경로는 260자 제한으로 패키지 Import 오류). 드라이브 여유 공간을 확인한다 |
| `04` | §6 `OnPostprocessAllAssets` 행 | "대비책"을 "필수 (의존성 + 내용 키 2중)"으로 수정. AD-3을 "U1 확정 (S1)"로 갱신 |
| `06` | S1 표 | 기호 매핑: 지시서 a→표 a, b→d(순서), c→b, d→c, e→(표에 없음, §8 "이름 변경·이동"), f→e, g→f, h→g, i→j, j→i. 표 h(spriteID와 internalID 관계)는 §4에서 확인함. 표 d의 "애니메이션 이름 변경"은 미검증 (§8) |

## 8. 미검증 (gap)

- Unity Test Runner(`-runTests`) 미사용: `-executeMethod` 스냅샷으로 대신했다. M2에서 U10 EditMode 테스트로 옮겨야 한다.
- i5 실패의 원인 (이동 콜백 안의 재Import 뒤 의존이 동작하지 않음). §5-1의 내용 키 검사로 우회할 수 있으나 그 동작 자체는 아직 구현·검증하지 않았다.
- §5-2 clip 라벨 조회는 구현·검증하지 않았다.
- 애니메이션 이름 변경, 6000.0 LTS 하위 호환, macOS, Play 모드 재생, 대형 시트(maxTextureSize 경계), Tight 메시.
- clip 재작성이 바이트 단위로 같은지 (VCS 잡음).
- 사용자 GUI 에디터에서 확인하지 않음 (Inspector의 Missing 표시는 직렬화 상태로 추정).
- 스냅샷과 로그는 세션 임시 폴더에만 있다 (영구 보관하지 않음). 재현: `gen-fixtures.mjs` → 드라이버 메서드 `Setup`, `ApplyFixture`, `MoveAssets`, `StaleThenManifest`, `FreshCopy`, `ReimportAndSnapshot`, `SnapshotOnly`.
