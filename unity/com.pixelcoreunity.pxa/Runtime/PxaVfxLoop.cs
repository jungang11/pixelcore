using UnityEngine;

namespace PixelcoreUnity.Pxa
{
    /// <summary>A looping effect that belongs to a place (a torch, a campfire): plays while this object is on. In the editor it shows its first frame.</summary>
    [ExecuteAlways]
    [RequireComponent(typeof(SpriteRenderer))]
    [AddComponentMenu("PXA/PXA Vfx Loop")]
    public sealed class PxaVfxLoop : MonoBehaviour
    {
        public PxaVfxLibrary library;
        [Tooltip("<asset id>/<animation>, e.g. fx_fire/torch")]
        public string effect = "fx_fire/torch";
        [Tooltip("Seconds into the loop at the start: several torches do not burn in step.")]
        public float offset;

        SpriteRenderer m_Renderer;
        PxaVfx.Handle m_Playing;
        float m_Wait;

        void OnEnable()
        {
            m_Renderer = GetComponent<SpriteRenderer>();
            var e = library != null ? library.Find(effect) : null;
            m_Renderer.sprite = e != null && e.frames.Length > 0 ? e.frames[0] : null;
            m_Renderer.enabled = !Application.isPlaying;
            m_Wait = offset;
        }

        void OnDisable() => m_Playing.Stop();

        void Update()
        {
            if (!Application.isPlaying || m_Playing.Playing) return;
            if ((m_Wait -= Time.deltaTime) > 0) return;
            m_Playing = PxaVfx.Play(effect, transform.position, m_Renderer.flipX, m_Renderer.sortingOrder);
        }
    }
}
