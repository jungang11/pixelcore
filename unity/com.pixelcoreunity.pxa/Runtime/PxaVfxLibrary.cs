using System;
using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa
{
    /// <summary>
    /// Every effect of the project (<c>pxa</c> assets of type <c>vfx</c>), ready to play by name: <c>"fx_hit/heavy"</c>.
    /// Written by PXA &gt; Effects &gt; Update Effect Library, and again after every import of an effect sheet.
    /// </summary>
    public sealed class PxaVfxLibrary : ScriptableObject
    {
        [Serializable]
        public sealed class Effect
        {
            [Tooltip("<asset id>/<animation>")]
            public string key;
            public Sprite[] frames = Array.Empty<Sprite>();
            [Tooltip("Second at which each frame starts.")]
            public float[] starts = Array.Empty<float>();
            public float length;
            public bool loop;
            [Tooltip("The place's light falls on it (dust, stone); off = it shines by itself (fire, magic).")]
            public bool lit;
            [Tooltip("Light it throws: 0 = none.")]
            public float lightIntensity;
            public float lightRadius;
            public Color lightColor = Color.white;
            public Vector2 lightAt;

            /// <summary>The frame to show at a time since the start; -1 when a one-shot effect is over.</summary>
            public int FrameAt(float t)
            {
                if (frames.Length == 0) return -1;
                if (loop && length > 0) t = Mathf.Repeat(t, length);
                else if (t >= length) return -1;
                int i = 0;
                while (i + 1 < starts.Length && t >= starts[i + 1]) i++;
                return i;
            }

            /// <summary>Its light at a time since the start: a one-shot flares and dies in whole-frame steps, a loop flickers a little.</summary>
            public float LightAt(float t)
            {
                int i = FrameAt(t);
                if (i < 0) return 0;
                if (loop) return lightIntensity * (0.92f + 0.08f * ((i * 5) % 3 - 1));
                float k = 1 - (float)i / frames.Length;
                return lightIntensity * k * k;
            }
        }

        public List<Effect> effects = new List<Effect>();
        public Material unlit, litMaterial;

        Dictionary<string, Effect> m_Index;

        /// <summary>The effect with this key ("fx_hit/heavy"), or null.</summary>
        public Effect Find(string key)
        {
            if (m_Index == null || m_Index.Count != effects.Count)
            {
                m_Index = new Dictionary<string, Effect>(StringComparer.Ordinal);
                foreach (var e in effects) if (e != null && !string.IsNullOrEmpty(e.key)) m_Index[e.key] = e;
            }
            return key != null && m_Index.TryGetValue(key, out var f) ? f : null;
        }

        void OnValidate() => m_Index = null;
        public void Changed() => m_Index = null;
    }
}
