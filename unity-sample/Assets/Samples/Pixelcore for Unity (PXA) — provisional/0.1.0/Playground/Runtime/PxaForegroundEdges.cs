using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// A foreground layer (parallax above 1) moves faster than the world, so where it touches the scene's edge it slides
    /// in from that edge as the camera reaches it (parallax 1.1 and an 80 px camera travel: 8 px of bare scene between
    /// the frame and the layer). This places each such layer as baked when the camera stands at the limit on its side,
    /// the only place that edge is seen; scene lights in the same band move with it. A layer that touches both sides,
    /// or an axis the camera cannot travel, is left as it is. Run time only, once at Start (after the parallax has its
    /// origin); a reimport during play resets the table and with it these shifts.
    /// </summary>
    [AddComponentMenu("PXA/Samples/PXA Foreground Edges")]
    [DefaultExecutionOrder(10)]   // after PxaSceneParallax.Start (useStartAsOrigin)
    public sealed class PxaForegroundEdges : MonoBehaviour
    {
        [Tooltip("The scene's parallax (its rest positions are shifted for this run).")]
        public PxaSceneParallax parallax;
        [Tooltip("The follow camera whose bounds and view give the camera limits.")]
        public PxaFollowCamera follow;

        void Start()
        {
            if (parallax == null || follow == null) return;
            var b = follow.bounds;
            float ppu = Mathf.Max(1e-4f, follow.pixelsPerUnit), px = 0.5f / Mathf.Max(1e-4f, parallax.PixelsPerUnit);
            // the camera's real limits: clamped and snapped as the follow camera places it (centred where the view
            // covers the scene)
            var limitMin = PxaCharacterMotion.Snap(PxaCharacterMotion.ClampCamera(b.min, follow.HalfView, b), ppu);
            var limitMax = PxaCharacterMotion.Snap(PxaCharacterMotion.ClampCamera(b.max, follow.HalfView, b), ppu);
            var layers = parallax.Layers;
            var bandShift = new System.Collections.Generic.Dictionary<Vector2, Vector2>();
            for (int i = 0; i < layers.Count; i++)
            {
                var l = layers[i];
                if (l.target == null || (l.parallax.x <= 1 && l.parallax.y <= 1)) continue;
                if (!Extent(l, out var e)) continue;
                var shift = Vector2.zero;
                // per axis: the camera limit on the side the layer touches (none or both, or no travel: no shift)
                for (int a = 0; a < 2; a++)
                {
                    if (l.parallax[a] <= 1 || Mathf.Approximately(limitMin[a], limitMax[a])) continue;
                    bool lo = e.min[a] <= b.min[a] + px, hi = e.max[a] >= b.max[a] - px;
                    if (lo == hi) continue;
                    var cam = parallax.origin;
                    cam[a] = lo ? limitMin[a] : limitMax[a];
                    shift[a] = -parallax.OffsetFor(l.parallax, cam)[a];
                }
                if (shift == Vector2.zero) continue;
                parallax.ShiftRest(i, shift);
                bandShift[l.parallax] = shift;
            }
            // a scene light in a shifted band (no sprite of its own) keeps its place on the art
            for (int i = 0; i < layers.Count; i++)
            {
                var l = layers[i];
                if (l.target != null && !Extent(l, out _) && bandShift.TryGetValue(l.parallax, out var s)) parallax.ShiftRest(i, s);
            }
        }

        /// <summary>The element's drawing at its rest position (world): its "sprite" child, else its other non-glow sprites.</summary>
        static bool Extent(PxaSceneParallax.Layer l, out Bounds e)
        {
            e = default;
            bool any = false;
            var main = l.target.Find("sprite");
            var rs = main != null ? main.GetComponents<SpriteRenderer>() : l.target.GetComponentsInChildren<SpriteRenderer>(true);
            foreach (var r in rs)
            {
                if (r.sprite == null || !r.enabled || !r.gameObject.activeInHierarchy || r.name.StartsWith("glow")) continue;
                if (!any) { e = r.bounds; any = true; } else e.Encapsulate(r.bounds);
            }
            if (!any) return false;
            // remove any parallax offset already applied (rest + offset = local position)
            var off = (Vector2)l.target.localPosition - l.rest;
            e.center -= l.target.parent != null ? l.target.parent.TransformVector(off) : (Vector3)off;
            return true;
        }
    }
}
