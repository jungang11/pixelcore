using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// A small dust puff where a foot lands (the <see cref="PxaCharacterAnimation.Footstep"/> event): four frames of
    /// a pixel cloud drawn at run time, held on whole pixels, drifting a little against the direction of travel.
    /// By default only when running. The puffs live under <see cref="container"/> (the actors' sorting group), sorted
    /// just behind the character.
    /// </summary>
    [AddComponentMenu("PXA/Samples/PXA Foot Dust")]
    public sealed class PxaFootDust : MonoBehaviour
    {
        public PxaCharacterAnimation character;
        public PxaPlayerController controller;
        [Tooltip("Parent of the puffs (the actors' SortingGroup object). Empty = this object's parent.")]
        public Transform container;
        public bool whenWalking;
        public bool whenRunning = true;
        public Color color = new Color32(0x9a, 0x86, 0x78, 0xff);
        [Range(0, 1)] public float alpha = 0.55f;
        [Tooltip("Frames per second of the puff (4 frames).")]
        public float fps = 14;
        public float pixelsPerUnit = 32;
        public string sortingLayerName = "Default";

        const int Frames = 4, Size = 9, Pool = 6;
        Sprite[] m_Sprites;
        Texture2D m_Texture;
        SpriteRenderer[] m_Puffs;
        float[] m_Age;
        Vector2[] m_Origin, m_Drift;
        int m_Next;

        void OnEnable()
        {
            if (character == null) character = GetComponentInChildren<PxaCharacterAnimation>();
            if (controller == null) controller = GetComponent<PxaPlayerController>();
            if (container == null) container = transform.parent;
            if (m_Sprites == null) BuildSprites();
            if (m_Puffs == null) BuildPool();
            if (character != null) character.Footstep += OnStep;
        }

        void OnDisable()
        {
            if (character != null) character.Footstep -= OnStep;
            if (m_Puffs != null) foreach (var p in m_Puffs) if (p != null) p.enabled = false;
        }

        void OnDestroy()
        {
            if (m_Puffs != null) foreach (var p in m_Puffs) if (p != null) Destroy(p.gameObject);
            if (m_Sprites != null) foreach (var s in m_Sprites) if (s != null) Destroy(s);
            if (m_Texture != null) Destroy(m_Texture);
        }

        void BuildSprites()
        {
            // frames side by side: a 3 px blob that grows to 9 × 5 and thins out (checker holes in the last frames)
            m_Texture = new Texture2D(Size * Frames, Size, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp, name = "PxaFootDust" };
            m_Texture.hideFlags = HideFlags.DontSave;
            var px = new Color32[Size * Frames * Size];
            float[] rx = { 1.6f, 2.6f, 3.6f, 4.4f }, ry = { 1.1f, 1.6f, 2.1f, 2.4f };
            for (int f = 0; f < Frames; f++)
            for (int y = 0; y < Size; y++)
            for (int x = 0; x < Size; x++)
            {
                float dx = x + 0.5f - Size * 0.5f, dy = y + 0.5f - 1.5f;   // the cloud sits on its bottom rows
                bool inside = dx * dx / (rx[f] * rx[f]) + dy * dy / (ry[f] * ry[f]) <= 1 && dy >= -1;
                if (inside && f >= 2 && ((x + y + f) & 1) == 1) inside = false;   // breaks up as it fades
                var c = color; c.a = inside ? alpha * (f == Frames - 1 ? 0.6f : 1) : 0;
                px[y * Size * Frames + f * Size + x] = c;
            }
            m_Texture.SetPixels32(px);
            m_Texture.Apply(false, true);
            m_Sprites = new Sprite[Frames];
            for (int f = 0; f < Frames; f++)
            {
                m_Sprites[f] = Sprite.Create(m_Texture, new Rect(f * Size, 0, Size, Size), new Vector2(4f / Size, 1f / Size), pixelsPerUnit, 0, SpriteMeshType.FullRect);
                m_Sprites[f].hideFlags = HideFlags.DontSave;
            }
        }

        void BuildPool()
        {
            m_Puffs = new SpriteRenderer[Pool];
            m_Age = new float[Pool];
            m_Origin = new Vector2[Pool];
            m_Drift = new Vector2[Pool];
            for (int i = 0; i < Pool; i++)
            {
                var go = new GameObject("dust") { hideFlags = HideFlags.DontSave };
                go.transform.SetParent(container, false);
                var r = go.AddComponent<SpriteRenderer>();
                r.sortingLayerName = sortingLayerName;
                r.enabled = false;
                m_Puffs[i] = r;
                m_Age[i] = -1;
            }
        }

        void OnStep(PxaGait gait, PxaView view)
        {
            if (gait == PxaGait.Run ? !whenRunning : !whenWalking) return;
            var v = controller != null ? controller.Velocity : Vector2.zero;
            Puff(transform.position, -v);
        }

        /// <summary>One puff at a place on the ground, drifting 3 px along <paramref name="away"/> (a landing, a skid).</summary>
        public void Puff(Vector2 at, Vector2 away)
        {
            if (m_Puffs == null) return;
            int i = m_Next; m_Next = (m_Next + 1) % Pool;
            m_Age[i] = 0;
            m_Origin[i] = at;
            m_Drift[i] = away.sqrMagnitude > 0 ? away.normalized * (3f / pixelsPerUnit) : Vector2.zero;   // 3 px against the travel
            var r = m_Puffs[i];
            r.sprite = m_Sprites[0];
            r.flipX = away.x > 0;
            r.enabled = true;
            Place(i, 0);
        }

        void LateUpdate()
        {
            if (m_Puffs == null) return;
            for (int i = 0; i < Pool; i++)
            {
                if (m_Age[i] < 0) continue;
                m_Age[i] += Time.deltaTime;
                int f = Mathf.FloorToInt(m_Age[i] * fps);
                if (f >= Frames) { m_Age[i] = -1; m_Puffs[i].enabled = false; continue; }
                m_Puffs[i].sprite = m_Sprites[f];
                Place(i, (f + 1f) / Frames);
            }
        }

        void Place(int i, float t)
        {
            var p = PxaCharacterMotion.Snap(m_Origin[i] + m_Drift[i] * t, pixelsPerUnit);
            m_Puffs[i].transform.position = new Vector3(p.x, p.y, 0);
            // just behind the character standing on the same row (+1 px further up the ground)
            m_Puffs[i].sortingOrder = PxaCharacterMotion.SortingOrderFor(m_Origin[i].y + 1f / pixelsPerUnit, pixelsPerUnit);
        }
    }
}
