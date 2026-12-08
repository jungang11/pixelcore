using System;
using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa
{
    /// <summary>
    /// Parallax of a PXA scene prefab (M3, 07 §11): every element of the scene is a child whose position the camera's
    /// movement shifts by (1 − parallax) per axis, so a layer with parallax 0.25 follows the camera by three quarters
    /// (it seems to move at a quarter of the camera speed); 1 = the world, above 1 = in front of it.
    /// The offset is measured from <see cref="origin"/> (the camera position at Start, unless <see cref="useStartAsOrigin"/>
    /// is off) and snapped to whole scene pixels, added to the target's rest position (zero for elements, the light's
    /// place for scene lights). The importer writes <see cref="Layers"/>; the other fields are yours
    /// and survive regeneration. Without a camera nothing moves (the prefab then shows the scene as baked).
    /// </summary>
    [DisallowMultipleComponent]
    [AddComponentMenu("PXA/PXA Scene Parallax")]
    public sealed class PxaSceneParallax : MonoBehaviour
    {
        [Serializable]
        public struct Layer
        {
            public string id;
            public Transform target;
            public Vector2 parallax;
            [Tooltip("Local position at rest (camera at the origin). Zero for scene elements; a light's place for scene lights.")]
            public Vector2 rest;
        }

        [Tooltip("Camera that drives the parallax. Empty = Camera.main.")]
        public Transform cameraTransform;
        [Tooltip("Take the camera position at Start as the rest position (offset 0).")]
        public bool useStartAsOrigin = true;
        [Tooltip("Camera position (world) at which every element sits where it was baked.")]
        public Vector2 origin;
        [Tooltip("Snap offsets to whole scene pixels (1 / pixels per unit).")]
        public bool pixelSnap = true;

        [SerializeField] float m_PixelsPerUnit = 32;
        [SerializeField] List<Layer> m_Layers = new List<Layer>();

        public float PixelsPerUnit => m_PixelsPerUnit;
        public IReadOnlyList<Layer> Layers => m_Layers;

        /// <summary>
        /// Moves element <paramref name="index"/>'s rest position by <paramref name="delta"/> (world units) for this run,
        /// e.g. to anchor a foreground layer at a camera limit. Meant for play mode (the change goes with play mode; a
        /// reimport's <see cref="Configure"/> replaces the table); in edit mode it edits the serialized table.
        /// </summary>
        public void ShiftRest(int index, Vector2 delta)
        {
            if (index < 0 || index >= m_Layers.Count) return;
            var l = m_Layers[index];
            l.rest += delta;
            m_Layers[index] = l;
        }

        /// <summary>Set by the importer on every regeneration.</summary>
        public void Configure(float pixelsPerUnit, List<Layer> layers)
        {
            m_PixelsPerUnit = pixelsPerUnit;
            m_Layers = layers ?? new List<Layer>();
        }

        Transform Cam
        {
            get
            {
                if (cameraTransform != null) return cameraTransform;
                var c = Camera.main;
                return c != null ? c.transform : null;
            }
        }

        void Start()
        {
            var cam = Cam;
            if (useStartAsOrigin && cam != null) origin = cam.position;
        }

        /// <summary>Offset of one element for a camera at <paramref name="camera"/> (world units).</summary>
        public Vector2 OffsetFor(Vector2 parallax, Vector2 camera)
        {
            var d = camera - origin;
            var off = new Vector2(d.x * (1 - parallax.x), d.y * (1 - parallax.y));
            if (pixelSnap && m_PixelsPerUnit > 0)
                off = new Vector2(Mathf.Round(off.x * m_PixelsPerUnit) / m_PixelsPerUnit, Mathf.Round(off.y * m_PixelsPerUnit) / m_PixelsPerUnit);
            return off;
        }

        void LateUpdate()
        {
            var cam = Cam;
            if (cam == null) return;
            Vector2 c = cam.position;
            for (int i = 0; i < m_Layers.Count; i++)
            {
                var l = m_Layers[i];
                if (l.target == null) continue;
                var off = OffsetFor(l.parallax, c);
                l.target.localPosition = new Vector3(l.rest.x + off.x, l.rest.y + off.y, l.target.localPosition.z);
            }
        }
    }
}
