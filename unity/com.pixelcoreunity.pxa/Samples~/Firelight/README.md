# 화로 하나로 노멀 맵 비교하기

Unity 6000.3의 URP 2D Renderer에서 이 폴더의 **Firelight.unity**를 열고 Play를 누른다.
Game 뷰는 16:9가 잘 맞는다. 두 버튼에는 현재 상태가 표시된다.

1. **Fire**를 눌러 불을 끄면 푸른 주변광만 남는다. 다시 누르면 화로 주변의 벽과 바닥이 밝아진다.
2. 불을 켜고 **Normals**를 번갈아 누른다. 화로 왼쪽 벽돌의 오른쪽 면, 오른쪽 벽돌의 왼쪽 면, 바닥 돌의 윗모서리를 본다.
3. 불을 끄면 노멀을 바꿔도 차이가 없다. 남은 Global Light 2D에는 빛이 오는 방향이 없다.

## 내 그림에 적용할 때

- 벽돌과 바닥은 한 장의 도트 그림이다. PXA의 `normalsOf`로 만든 `Hearth__normal.png`가 `Hearth.png`의 보조 텍스처 `_NormalMap`에 연결돼 있다. Hearth에는 `Sprite-Lit-Default`, 불꽃에는 `Sprite-Unlit-Default`를 쓴다.
- 색 그림에 강한 불빛이나 그림자를 미리 그려 두면 실시간 빛까지 더해져 하이라이트가 날아가고 불을 꺼도 밝은 부분이 남는다. 먼저 색 그림의 명암을 줄이고 광원 세기를 맞춘다.
- 광원의 **Target Sorting Layers**에 벽과 바닥의 **Sorting Layer**가 있어야 한다. 이 장면은 모두 Default이고 불꽃의 Order in Layer만 1이다.
- Flame 아래 두 Light 2D 중 하나만 켠다. **Normal Map Quality**가 Accurate인 쪽은 표면 방향을 반영하고 Disabled인 쪽은 거리만으로 밝기가 달라진다. 같은 광원을 복제할 때 두 개가 동시에 켜지지 않게 한다.

그림과 코드의 라이선스는 패키지와 같은 MIT다.
