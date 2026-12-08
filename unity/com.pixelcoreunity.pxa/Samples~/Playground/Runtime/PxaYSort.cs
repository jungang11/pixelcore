using UnityEngine;
using UnityEngine.Rendering;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Depth by ground position: sets this object's SortingGroup order from its pivot's y (the feet / base), so what
    /// stands lower on screen draws in front. Put the actors (hero, props) as children of one object with its own
    /// SortingGroup placed between the scene's layers (e.g. above the quay and its light layer, below the foreground):
    /// the orders here then only sort the actors among themselves. Play mode only (an edit-mode update would write the
    /// order into scenes and prefab instances as overrides); set the order once when placing objects (the Playground
    /// builder does).
    /// </summary>
    [RequireComponent(typeof(SortingGroup))]
    [AddComponentMenu("PXA/Samples/PXA Y Sort")]
    public sealed class PxaYSort : MonoBehaviour
    {
        public float pixelsPerUnit = 32;
        [Tooltip("Added to the order (e.g. +1 keeps a prop in front of an actor standing on the same pixel row).")]
        public int offset;

        SortingGroup m_Group;

        void OnEnable()
        {
            m_Group = GetComponent<SortingGroup>();
            Apply();
        }

        void LateUpdate() => Apply();

        public void Apply()
        {
            if (m_Group == null) return;
            int o = PxaCharacterMotion.SortingOrderFor(transform.position.y, pixelsPerUnit, offset);
            if (m_Group.sortingOrder != o) m_Group.sortingOrder = o;
        }
    }
}
