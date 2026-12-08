using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
#if PXA_URP
using UnityEngine.Rendering.Universal;
#endif

namespace PixelcoreUnity.Pxa
{
    /// <summary>
    /// The lights of a PXA scene (M5, D-28; 07 §13) on the prefab's <c>Lights</c> child: one <see cref="PxaSceneLight"/>
    /// per light of the manifest, and the glow renderers (the scene's emissive px per band, PXA/Sprite Glow, additive).
    /// At run time (never in edit mode) it switches and scales them every frame:
    ///   lights   the Light2D of each light when <see cref="light2D"/> is on (URP 2D Renderer: lights lit sprites such
    ///            as characters; the baked scene is unlit and does not change), intensity = baked × the scales ×
    ///            flicker × the loop clip. Off by default: a Light2D changes every lit sprite of the scene
    ///   glow     additive HDR sprites over the emitters, so a Bloom with a threshold above 1 (Assets &gt; Create &gt; PXA &gt;
    ///            Glow Bloom Profile) blooms the lamps and nothing else. Needs an HDR camera: <see cref="GlowMode.Auto"/>
    ///            shows it only then (on an LDR camera it would only whiten the emitter px).
    /// Lights off (or glow off) = the scene exactly as baked.
    /// </summary>
    [DisallowMultipleComponent]
    [AddComponentMenu("PXA/PXA Scene Lights")]
    public sealed class PxaSceneLights : MonoBehaviour
    {
        public enum GlowMode { Auto, On, Off }

        [Tooltip("Every light and glow of the scene. Off = the scene as baked.")]
        public bool lightsOn = true;
        [Tooltip("Multiplies every light and glow (day / night, dimming).")]
        [Min(0)] public float intensityScale = 1;
        [Tooltip("Switch on the Light2D of each light at run time (URP 2D Renderer). It lights every *lit* sprite of the " +
                 "scene: without a Global Light 2D, lit sprites outside the lights go dark. Off = no sprite changes.")]
        public bool light2D;
        [Tooltip("Light2D intensity per unit of engine intensity.")]
        [Min(0)] public float light2DScale = 1;
        [Tooltip("Auto: glow only when the camera can bloom it (camera HDR, the pipeline's HDR, Post Processing on the camera " +
                 "and an active Bloom in its volumes). Off: never. On: always.")]
        public GlowMode glow = GlowMode.Auto;
        [Tooltip("HDR multiplier of the glow sprites (added on top of the emitter px). With the PXA bloom profile " +
                 "(threshold 1.5) values around 4 bloom clearly.")]
        [Min(0)] public float glowIntensity = 4;
        [Tooltip("Camera for the Auto glow test. Empty = Camera.main.")]
        public Camera targetCamera;

        [SerializeField] List<PxaSceneLight> m_Lights = new List<PxaSceneLight>();
        [Tooltip("Glow of emitters that belong to no light (lit windows); scaled by the scene's switch only.")]
        [SerializeField] List<SpriteRenderer> m_Glow = new List<SpriteRenderer>();

        public IReadOnlyList<PxaSceneLight> Lights => m_Lights;
        public IReadOnlyList<SpriteRenderer> SceneGlow => m_Glow;

        MaterialPropertyBlock m_Mpb;

        /// <summary>Set by the importer on every regeneration (lights in manifest order; removed ones are not listed).</summary>
        public void Configure(List<PxaSceneLight> lights, List<SpriteRenderer> sceneGlow)
        {
            m_Lights = lights ?? new List<PxaSceneLight>();
            m_Glow = sceneGlow ?? new List<SpriteRenderer>();
        }

        /// <summary>The light with this id (the light's name in the scene page), or null.</summary>
        public PxaSceneLight Get(string id)
        {
            foreach (var l in m_Lights) if (l != null && l.Id == id) return l;
            return null;
        }

        public void SetLightsOn(bool value) => lightsOn = value;

        public void SetIntensityScale(float value) => intensityScale = Mathf.Max(0, value);

        /// <summary>Switches one light (and its glow); false when there is no light with that id.</summary>
        public bool SetLightOn(string id, bool value)
        {
            var l = Get(id);
            if (l == null) return false;
            l.on = value;
            return true;
        }

        /// <summary>
        /// Whether the glow is shown this frame. Auto: only when the camera renders HDR with a Bloom (URP: camera HDR,
        /// pipeline HDR, Post Processing on the camera, an active Bloom in the volume stack); without a bloom the glow
        /// would only whiten the emitter px, so the scene stays as baked.
        /// </summary>
        public bool GlowActive
        {
            get
            {
                if (glow == GlowMode.Off) return false;
                if (glow == GlowMode.On) return true;
                var cam = targetCamera != null ? targetCamera : Camera.main;
                return cam != null && cam.allowHDR && PipelineHdr() && CameraBlooms(cam);
            }
        }

        static bool CameraBlooms(Camera cam)
        {
#if PXA_URP
            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset)
            {
                var data = cam.GetComponent<UniversalAdditionalCameraData>();
                if (data == null || !data.renderPostProcessing) return false;
                var stack = VolumeManager.instance != null ? VolumeManager.instance.stack : null;
                var bloom = stack != null ? stack.GetComponent<Bloom>() : null;
                return bloom != null && bloom.IsActive();
            }
#endif
            return true;   // built-in pipeline: the camera's own effects decide
        }

        static bool PipelineHdr()
        {
#if PXA_URP
            var urp = GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
            if (urp != null) return urp.supportsHDR;
#endif
            return GraphicsSettings.currentRenderPipeline == null;   // built-in: the camera decides
        }

        void OnDisable()
        {
            if (!Application.isPlaying) return;
            // a disabled component leaves the scene as baked: glow hidden, Light2Ds off (as in the prefab)
            foreach (var r in m_Glow) if (r != null) r.enabled = false;
            foreach (var l in m_Lights)
            {
                if (l == null) continue;
                foreach (var r in l.Glow) if (r != null) r.enabled = false;
                ApplyLight2D(l.Light2D, false, 0, l.BakedColor);
            }
        }

        void LateUpdate() => ApplyNow(Time.time);

        /// <summary>Applies every light and glow for time <paramref name="t"/> (LateUpdate calls it; tests too).</summary>
        public void ApplyNow(float t)
        {
            if (m_Mpb == null) m_Mpb = new MaterialPropertyBlock();
            bool g = GlowActive;
            foreach (var l in m_Lights) if (l != null && l.isActiveAndEnabled) l.Apply(lightsOn, intensityScale, light2D, light2DScale, glowIntensity, g, t, m_Mpb);
            foreach (var r in m_Glow) ApplyGlow(r, g && lightsOn && intensityScale > 0, glowIntensity * intensityScale, m_Mpb);
        }

        /// <summary>Shows one glow renderer at an HDR multiplier (MaterialPropertyBlock _Intensity), or hides it.</summary>
        public static void ApplyGlow(SpriteRenderer r, bool show, float intensity, MaterialPropertyBlock mpb)
        {
            if (r == null) return;
            if (r.enabled != show) r.enabled = show;
            if (!show) return;
            r.GetPropertyBlock(mpb);
            mpb.SetFloat(IntensityId, intensity);
            r.SetPropertyBlock(mpb);
        }

        static readonly int IntensityId = Shader.PropertyToID("_Intensity");

        /// <summary>Drives a Light2D (URP) given as a Behaviour; nothing without URP.</summary>
        public static void ApplyLight2D(Behaviour light, bool on, float intensity, Color color)
        {
            if (light == null) return;
            if (light.enabled != on) light.enabled = on;
#if PXA_URP
            if (on && light is Light2D l2)
            {
                l2.intensity = intensity;
                l2.color = color;
            }
#endif
        }
    }
}
