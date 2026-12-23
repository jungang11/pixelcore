using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// A pixel contact shadow under a character: an ellipse drawn at run time on the scene's pixel grid with two alpha
    /// steps (core and rim), in the scene's darkest colour, like the props' <c>&lt;id&gt;__shadow</c> sprites (over blend,
    /// alpha 0.6 / 0.3). Centred on this object (put it at the feet, the sheet's pivot).
    /// </summary>
    [RequireComponent(typeof(SpriteRenderer))]
    [AddComponentMenu("PXA/Samples/PXA Blob Shadow")]
    public sealed class PxaBlobShadow : MonoBehaviour
    {
        [Tooltip("Ellipse size in pixels (even numbers keep it centred on the pixel grid).")]
        public Vector2Int size = new Vector2Int(30, 8);
        [Tooltip("Colour (the scene's darkest palette colour reads as shade, black reads as a hole).")]
        public Color color = new Color32(0x06, 0x04, 0x08, 0xff);
        [Range(0, 1)] public float coreAlpha = 0.6f;
        [Range(0, 1)] public float rimAlpha = 0.3f;
        [Tooltip("Rim width in pixels.")]
        [Min(0)] public int rim = 2;
        public float pixelsPerUnit = 32;

        Texture2D m_Texture;
        Sprite m_Sprite;

        void OnEnable() => Build();

        void OnDisable()
        {
            var r = GetComponent<SpriteRenderer>();
            if (r != null && r.sprite == m_Sprite) r.sprite = null;
            if (m_Sprite != null) Destroy(m_Sprite);
            if (m_Texture != null) Destroy(m_Texture);
        }

        void Build()
        {
            int w = Mathf.Max(2, size.x), h = Mathf.Max(2, size.y);
            m_Texture = new Texture2D(w, h, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp, name = "PxaBlobShadow" };
            m_Texture.hideFlags = HideFlags.DontSave;
            var px = new Color32[w * h];
            float a = w * 0.5f, b = h * 0.5f, ia = Mathf.Max(0.5f, a - rim), ib = Mathf.Max(0.5f, b - rim * 0.5f);
            for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++)
            {
                float dx = x + 0.5f - a, dy = y + 0.5f - b;   // pixel centres: symmetric about the middle
                float outer = dx * dx / (a * a) + dy * dy / (b * b), inner = dx * dx / (ia * ia) + dy * dy / (ib * ib);
                float al = outer > 1 ? 0 : inner <= 1 ? coreAlpha : rimAlpha;
                var c = color; c.a = al;
                px[y * w + x] = c;
            }
            m_Texture.SetPixels32(px);
            m_Texture.Apply(false, true);
            m_Sprite = Sprite.Create(m_Texture, new Rect(0, 0, w, h), new Vector2(0.5f, 0.5f), pixelsPerUnit, 0, SpriteMeshType.FullRect);
            m_Sprite.name = "PxaBlobShadow";
            m_Sprite.hideFlags = HideFlags.DontSave;
            GetComponent<SpriteRenderer>().sprite = m_Sprite;
        }
    }
}
