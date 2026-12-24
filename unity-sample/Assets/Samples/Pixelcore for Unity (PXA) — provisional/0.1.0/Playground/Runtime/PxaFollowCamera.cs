using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Smooth follow for a pixel-art camera: eases towards the target, stays inside the scene's bounds (a view as
    /// large as the bounds stays centred) and sits on whole scene pixels, so the pixel-snapped scene layers and
    /// sprites never shimmer. The snap keeps the target's lag whole (<see cref="PxaCharacterMotion.SnapFollow"/>): a
    /// pixel-snapped hero does not flicker by a pixel against the scene while the camera follows. Runs before the
    /// scene's <see cref="PxaSceneParallax"/> (which reads the camera in LateUpdate), so the parallax always uses this
    /// frame's camera.
    /// </summary>
    [DefaultExecutionOrder(-50)]
    [AddComponentMenu("PXA/Samples/PXA Follow Camera")]
    public sealed class PxaFollowCamera : MonoBehaviour
    {
        public Transform target;
        [Tooltip("Added to the target position (e.g. up by half a character so the hero is not at the screen's centre line).")]
        public Vector2 offset = new Vector2(0, 1);
        [Tooltip("Seconds to catch up (0 = locked to the target).")]
        [Min(0)] public float smoothTime = 0.2f;
        [Tooltip("The scene's extent in world units (a 640 × 360 px scene at 32 ppu centred on the origin: -10, -5.625, 20, 11.25).")]
        public Rect bounds = new Rect(-10, -5.625f, 20, 11.25f);
        [Tooltip("The camera's view in scene pixels (the Pixel Perfect Camera's reference resolution).")]
        public Vector2Int viewPixels = new Vector2Int(480, 270);
        public float pixelsPerUnit = 32;
        [Tooltip("Keep the camera on whole scene pixels.")]
        public bool snap = true;

        Vector2 m_Pos, m_Vel;

        /// <summary>Half the view in world units.</summary>
        public Vector2 HalfView => new Vector2(viewPixels.x, viewPixels.y) * (0.5f / Mathf.Max(1e-4f, pixelsPerUnit));

        void OnEnable()
        {
            var t = Target();
            m_Pos = Clamp(t);
            m_Vel = Vector2.zero;
            Place(t);
        }

        [Tooltip("0 = no shaking (a setting some players need).")]
        [Range(0, 1)] public float shakeScale = 1;
        float m_ShakeAt = -100, m_ShakeFor, m_ShakePixels;

        /// <summary>Shakes the view by whole pixels for a moment (a hit).</summary>
        public void Shake(float pixels, float seconds) { m_ShakeAt = Time.time; m_ShakeFor = seconds; m_ShakePixels = pixels; }

        /// <summary>Jumps to the target (after a teleport or a cut), no easing.</summary>
        public void SnapToTarget() => OnEnable();

        Vector2 Target() => target != null ? (Vector2)target.position + offset : (Vector2)transform.position;
        Vector2 Clamp(Vector2 w) => PxaCharacterMotion.ClampCamera(w, HalfView, bounds);

        void LateUpdate()
        {
            var t = Target();
            var w = Clamp(t);
            m_Pos = smoothTime > 0 ? Vector2.SmoothDamp(m_Pos, w, ref m_Vel, smoothTime) : w;
            Place(t);
        }

        void Place(Vector2 t)
        {
            var p = m_Pos;
            if (snap)
            {
                // whole-pixel lag behind the target as it is drawn (snapped body; the offset snapped on its own), then the
                // bounds (whole pixels when the scene and the view are): no 1 px flicker
                var body = target != null ? (Vector2)target.position : t;
                var o = target != null ? PxaCharacterMotion.Snap(offset, pixelsPerUnit) : Vector2.zero;
                p = PxaCharacterMotion.SnapFollow(body, m_Pos - o, pixelsPerUnit) + o;
                p = PxaCharacterMotion.Snap(Clamp(p), pixelsPerUnit);
            }
            p += PxaActionRules.Shake(Time.time - m_ShakeAt, m_ShakeFor, m_ShakePixels * shakeScale, pixelsPerUnit);
            transform.position = new Vector3(p.x, p.y, transform.position.z);
        }
    }
}
