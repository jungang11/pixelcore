using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>Something the action sample's sword can strike (a barrel, a practice post): it rocks on the pixel grid and settles.</summary>
    [AddComponentMenu("PXA/Samples/PXA Hit Target")]
    public sealed class PxaHitTarget : MonoBehaviour
    {
        public static readonly List<PxaHitTarget> All = new List<PxaHitTarget>();

        [Tooltip("The child that rocks. Empty = the first SpriteRenderer below.")]
        public Transform visual;
        public float pixelsPerUnit = 32;
        [Min(0.05f)] public float settle = 0.35f;

        public int Strikes { get; private set; }

        float m_Age = 100, m_Pixels;
        int m_Dir;
        Vector3 m_Rest;

        void OnEnable()
        {
            All.Add(this);
            if (visual == null) { var r = GetComponentInChildren<SpriteRenderer>(); if (r != null) visual = r.transform; }
            if (visual != null) m_Rest = visual.localPosition;
        }

        void OnDisable()
        {
            All.Remove(this);
            if (visual != null) visual.localPosition = m_Rest;
        }

        public void Strike(int direction, float pixels)
        {
            Strikes++;
            m_Dir = direction;
            m_Pixels = pixels + 2;
            m_Age = 0;
        }

        void LateUpdate()
        {
            if (visual == null || m_Age > settle) return;
            m_Age += Time.deltaTime;
            float k = Mathf.Clamp01(m_Age / settle), x = Mathf.Round(m_Pixels * (1 - k) * Mathf.Cos(k * 14)) * m_Dir;
            visual.localPosition = m_Rest + new Vector3(m_Age >= settle ? 0 : x / pixelsPerUnit, 0, 0);
        }
    }
}
