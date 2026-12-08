using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa
{
    /// <summary>
    /// One light of a PXA scene (M5, D-28; 07 §13): an object under the prefab's <c>Lights</c> child, named after the
    /// light's id in the manifest, at the place the scene page lit it (the parallax component moves it with its band).
    /// The importer writes the baked data (colour, intensity, radius, kind, glow renderers, the Light2D it created);
    /// the fields under "Yours" survive regeneration. <see cref="PxaSceneLights"/> on the <c>Lights</c> object drives
    /// every light at run time: on / off, intensity scales, flicker, the loop clip's intensity, the glow and the Light2D.
    /// Nothing runs in edit mode: the prefab shows the scene as baked.
    /// </summary>
    [DisallowMultipleComponent]
    [AddComponentMenu("PXA/PXA Scene Light")]
    public sealed class PxaSceneLight : MonoBehaviour
    {
        // ---- written by the importer on every regeneration ------------------------------------------------------
        [SerializeField] string m_Id = "";
        [SerializeField] string m_Kind = "point";
        [SerializeField] string m_Layer = "";
        [Tooltip("Colour as baked (sRGB).")]
        [SerializeField] Color m_Color = Color.white;
        [Tooltip("Engine intensity as baked.")]
        [SerializeField] float m_Intensity = 1;
        [Tooltip("Reach in world units (engine radius / pixels per unit).")]
        [SerializeField] float m_Radius = 1;
        [SerializeField] bool m_Soft, m_Important;
        [SerializeField] List<SpriteRenderer> m_Glow = new List<SpriteRenderer>();
        [Tooltip("The Light2D the importer added (URP 2D Renderer), null when none.")]
        [SerializeField] Behaviour m_Light2D;
        [SerializeField] bool m_Light2DAdded;

        // ---- driven by the scene's loop clip (lights that change over the loop) -------------------------------------
        [Tooltip("Intensity of the current loop frame (the loop clip animates it; = the baked intensity otherwise).")]
        [SerializeField] float m_ClipIntensity = 1;
        [Tooltip("1 = lit on the current loop frame (the loop clip animates it).")]
        [SerializeField] float m_ClipOn = 1;

        // ---- yours (kept on regeneration) ---------------------------------------------------------------------------
        [Header("Yours")]
        [Tooltip("This light is on (also needs PxaSceneLights.lightsOn).")]
        public bool on = true;
        [Tooltip("Multiplies the intensity of this light and its glow.")]
        [Min(0)] public float intensityScale = 1;
        [Tooltip("Multiplies the baked colour (Light2D colour).")]
        public Color tint = Color.white;
        [Tooltip("Random flicker: 0 = steady, 0.3 = ±30 % of the intensity.")]
        [Range(0, 1)] public float flicker;
        [Tooltip("Flicker changes per second.")]
        [Min(0)] public float flickerSpeed = 8;

        public string Id => m_Id;
        public string Kind => m_Kind;
        /// <summary>The static element (parallax band) the light belongs to; empty = the play plane.</summary>
        public string Layer => m_Layer;
        public Color BakedColor => m_Color;
        public float BakedIntensity => m_Intensity;
        public float Radius => m_Radius;
        public bool Soft => m_Soft;
        public bool Important => m_Important;
        public IReadOnlyList<SpriteRenderer> Glow => m_Glow;
        /// <summary>The Light2D (as a Behaviour; cast to UnityEngine.Rendering.Universal.Light2D) or null.</summary>
        public Behaviour Light2D => m_Light2D;
        /// <summary>Intensity factor of the last frame (0 = dark), for scripts that follow the light.</summary>
        public float Factor { get; private set; } = 1;

        /// <summary>Set by the importer on every regeneration.</summary>
        public void Configure(string id, string kind, string layer, Color srgb, float intensity, float radius, bool soft, bool important, List<SpriteRenderer> glow)
        {
            m_Id = id; m_Kind = kind; m_Layer = layer ?? ""; m_Color = srgb; m_Intensity = intensity; m_Radius = radius;
            m_Soft = soft; m_Important = important; m_Glow = glow ?? new List<SpriteRenderer>();
            m_ClipIntensity = intensity; m_ClipOn = 1;
        }

        /// <summary>Set by the importer when it adds (or finds) the Light2D of this light.</summary>
        public void SetLight2D(Behaviour light, bool added)
        {
            m_Light2D = light;
            if (added) m_Light2DAdded = true;
        }

        /// <summary>True once the importer has added a Light2D here (a removed one is not added again).</summary>
        public bool Light2DAdded => m_Light2DAdded;

        /// <summary>The loop clip's intensity share of this frame (1 for a light that does not change).</summary>
        float ClipShare => m_Intensity > 0 ? m_ClipIntensity / m_Intensity : m_ClipOn;

        /// <summary>Deterministic flicker in [1 − flicker, 1 + flicker] (value noise on time, seeded by the id).</summary>
        public float FlickerAt(float time)
        {
            if (flicker <= 0 || flickerSpeed <= 0) return 1;
            uint h = 2166136261;   // FNV-1a: the same seed on every runtime (string.GetHashCode may be randomised)
            foreach (char c in m_Id) h = (h ^ c) * 16777619;
            float seed = (h & 0xffff) * 0.0137f;
            float n = Mathf.PerlinNoise(time * flickerSpeed, seed) * 2 - 1;
            return Mathf.Max(0, 1 + n * flicker);
        }

        void OnDisable()
        {
            // a light switched off as an object leaves no glow or Light2D behind (its glow renderers live under the elements)
            if (!Application.isPlaying) return;
            Factor = 0;
            PxaSceneLights.ApplyLight2D(m_Light2D, false, 0, m_Color);
            for (int i = 0; i < m_Glow.Count; i++) PxaSceneLights.ApplyGlow(m_Glow[i], false, 0, null);
        }

        /// <summary>Applies one frame (PxaSceneLights calls it from LateUpdate).</summary>
        internal void Apply(bool lightsOn, float sceneScale, bool useLight2D, float lightScale, float glowIntensity, bool glowActive, float time, MaterialPropertyBlock mpb)
        {
            bool lit = lightsOn && on && m_ClipOn > 0.5f;
            float f = lit ? sceneScale * intensityScale * ClipShare * FlickerAt(time) : 0;
            Factor = f;
            PxaSceneLights.ApplyLight2D(m_Light2D, useLight2D && f > 0, m_Intensity * f * lightScale, m_Color * tint);
            for (int i = 0; i < m_Glow.Count; i++) PxaSceneLights.ApplyGlow(m_Glow[i], glowActive && f > 0, glowIntensity * f, mpb);
        }
    }
}
