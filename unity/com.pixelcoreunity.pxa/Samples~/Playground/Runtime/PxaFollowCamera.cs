using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Smooth follow for a pixel-art camera: eases towards the target, stays inside the scene's bounds (a view as
    /// large as the bounds stays centred) and sits on whole scene pixels, so the pixel-snapped scene layers and
    /// sprites never shimmer. Runs before the scene's <see cref="PxaSceneParallax"/> (which reads the camera in
    /// LateUpdate), so the parallax always uses this frame's camera.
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
        public Vector2Int viewPixels = new Vector2Int(640, 360);
        public float pixelsPerUnit = 32;
        [Tooltip("Keep the camera on whole scene pixels.")]
        public bool snap = true;

        Vector2 m_Pos, m_Vel;

        Vector2 HalfView => new Vector2(viewPixels.x, viewPixels.y) * (0.5f / Mathf.Max(1e-4f, pixelsPerUnit));

        void OnEnable()
        {
            m_Pos = Wanted();
            m_Vel = Vector2.zero;
            Place();
        }

        Vector2 Wanted()
        {
            Vector2 w = target != null ? (Vector2)target.position + offset : (Vector2)transform.position;
            return PxaCharacterMotion.ClampCamera(w, HalfView, bounds);
        }

        void LateUpdate()
        {
            var w = Wanted();
            m_Pos = smoothTime > 0 ? Vector2.SmoothDamp(m_Pos, w, ref m_Vel, smoothTime) : w;
            Place();
        }

        void Place()
        {
            var p = snap ? PxaCharacterMotion.Snap(m_Pos, pixelsPerUnit) : m_Pos;
            transform.position = new Vector3(p.x, p.y, transform.position.z);
        }
    }
}
