using System.Collections.Generic;
using UnityEngine;
#if PXA_URP
using UnityEngine.Rendering.Universal;
#endif

namespace PixelcoreUnity.Pxa
{
    /// <summary>
    /// Plays the effects of a <see cref="PxaVfxLibrary"/> from a pool: <c>PxaVfx.Play("fx_hit/heavy", at)</c>. Frames are
    /// swapped on whole pixels, no Animator. An effect that has a light in its spec lights its surroundings (URP 2D).
    /// Put one in the scene; with none, Play does nothing.
    /// </summary>
    [DefaultExecutionOrder(60)]
    [AddComponentMenu("PXA/PXA Vfx")]
    public sealed class PxaVfx : MonoBehaviour
    {
        public PxaVfxLibrary library;
        [Tooltip("Parent of the effects, e.g. the SortingGroup of the characters. Empty = this object.")]
        public Transform container;
        public float pixelsPerUnit = 32;
        public string sortingLayerName = "Default";
        [Tooltip("Sorting order of an effect without its own.")]
        public int order = 20000;
        [Tooltip("Scales the light of every effect (0 = off).")]
        [Range(0, 3)] public float lights = 1;
        [Tooltip("Height of the lights over the picture (units) for sprites with a normal map; 0 = the lights only tint.")]
        [Range(0, 6)] public float form = 1.1f;

        /// <summary>The player in the scene that was switched on last.</summary>
        public static PxaVfx Active { get; private set; }

        /// <summary>A playing effect. It stays valid when the effect is over: then it does nothing.</summary>
        public readonly struct Handle
        {
            readonly PxaVfx m_Owner; readonly int m_Slot, m_Turn;
            internal Handle(PxaVfx o, int slot, int turn) { m_Owner = o; m_Slot = slot; m_Turn = turn; }
            Slot S => m_Owner != null && m_Slot < m_Owner.m_Slots.Count && m_Owner.m_Slots[m_Slot].turn == m_Turn && m_Owner.m_Slots[m_Slot].effect != null ? m_Owner.m_Slots[m_Slot] : null;
            public bool Playing => S != null;
            public void Stop() { var s = S; if (s != null) m_Owner.Free(s); }
            public void Move(Vector2 at) { var s = S; if (s != null) { s.at = at; m_Owner.Place(s); } }
            /// <summary>Its light in this place: scales the intensity, and the reach when a radius (units) is given.</summary>
            public void Light(float scale, float radius = 0) { var s = S; if (s != null) { s.lightScale = scale; s.radius = radius; m_Owner.Lamp(s); } }
            public void Order(int order) { var s = S; if (s != null) s.r.sortingOrder = order; }
        }

        internal sealed class Slot
        {
            public SpriteRenderer r; public PxaVfxLibrary.Effect effect; public float age; public int turn, frame; public Vector2 at; public bool left, unscaled; public Transform follow; public float lightScale = 1, radius;
#if PXA_URP
            public Light2D light;
#endif
        }
        readonly List<Slot> m_Slots = new List<Slot>();
        static readonly HashSet<string> s_Missing = new HashSet<string>();

        void OnEnable() => Active = this;
        void OnDisable()
        {
            if (Active == this) Active = null;
            foreach (var s in m_Slots) if (s.effect != null) Free(s);
        }

        /// <summary>Plays an effect with its pivot at a place (world units).</summary>
        /// <param name="left">mirrored: the effect was drawn facing right</param>
        /// <param name="order">sorting order (null = <see cref="order"/>)</param>
        /// <param name="follow">the effect keeps its distance to this object</param>
        /// <param name="unscaled">runs on through a hit stop or a pause</param>
        public static Handle Play(string key, Vector2 at, bool left = false, int? order = null, Transform follow = null, bool unscaled = false) =>
            Active != null ? Active.PlayHere(key, at, left, order, follow, unscaled) : default;

        public Handle PlayHere(string key, Vector2 at, bool left = false, int? sort = null, Transform follow = null, bool unscaled = false)
        {
            var e = library != null ? library.Find(key) : null;
            if (e == null || e.frames.Length == 0)
            {
                if (s_Missing.Add(key ?? "")) Debug.LogWarning($"[PXA] effect \"{key}\" is not in the library (build it with pxa; PXA > Effects > Update Effect Library)", this);
                return default;
            }
            int i = m_Slots.FindIndex(x => x.effect == null);
            if (i < 0) { i = m_Slots.Count; m_Slots.Add(Make(i)); }
            var s = m_Slots[i];
            s.effect = e; s.age = 0; s.frame = 0; s.left = left; s.unscaled = unscaled; s.follow = follow; s.turn++; s.lightScale = 1; s.radius = 0;
            s.at = follow != null ? at - (Vector2)follow.position : at;
            s.r.sharedMaterial = e.lit && library.litMaterial != null ? library.litMaterial : library.unlit;
            s.r.sprite = e.frames[0];
            s.r.flipX = left;
            s.r.sortingOrder = sort ?? order;
            s.r.gameObject.SetActive(true);
            Place(s);
            Lamp(s);
            return new Handle(this, i, s.turn);
        }

        Slot Make(int i)
        {
            var go = new GameObject("fx " + i) { hideFlags = HideFlags.DontSave };
            go.transform.SetParent(container != null ? container : transform, false);
            var s = new Slot { r = go.AddComponent<SpriteRenderer>() };
            s.r.sortingLayerName = sortingLayerName;
            return s;
        }

        void Free(Slot s)
        {
            s.effect = null;
            s.follow = null;
            if (s.r != null) s.r.gameObject.SetActive(false);
        }

        void LateUpdate()
        {
            foreach (var s in m_Slots)
            {
                if (s.effect == null) continue;
                if (s.r == null) { s.effect = null; continue; }
                s.age += s.unscaled ? Time.unscaledDeltaTime : Time.deltaTime;
                int f = s.effect.FrameAt(s.age);
                if (f < 0) { Free(s); continue; }
                if (f != s.frame) { s.frame = f; s.r.sprite = s.effect.frames[f]; }
                Place(s);
                Lamp(s);
            }
        }

        void Place(Slot s)
        {
            var p = PxaCharacterMotion.Snap(s.follow != null ? (Vector2)s.follow.position + s.at : s.at, pixelsPerUnit);
            s.r.transform.position = new Vector3(p.x, p.y, 0);
        }

        void Lamp(Slot s)
        {
#if PXA_URP
            float k = lights * s.lightScale * s.effect.LightAt(s.age);
            if (k <= 0) { if (s.light != null) s.light.enabled = false; return; }
            if (s.light == null)
            {
                var go = new GameObject("light") { hideFlags = HideFlags.DontSave };
                go.transform.SetParent(s.r.transform, false);
                s.light = go.AddComponent<Light2D>();
                s.light.lightType = Light2D.LightType.Point;
                if (form > 0) PxaForm.Use(s.light, form);
                s.light.falloffIntensity = 0.65f;
            }
            s.light.enabled = true;
            s.light.color = s.effect.lightColor;
            s.light.intensity = k;
            s.light.pointLightInnerRadius = 0;
            s.light.pointLightOuterRadius = s.radius > 0 ? s.radius : s.effect.lightRadius;
            s.light.transform.localPosition = new Vector3(s.effect.lightAt.x * (s.left ? -1 : 1), s.effect.lightAt.y, 0);
#endif
        }
    }
}
