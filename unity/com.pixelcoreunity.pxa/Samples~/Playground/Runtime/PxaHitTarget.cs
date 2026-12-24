using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Something a sword can strike (a barrel, a post, a foe): it rocks on the pixel grid and settles. With
    /// <see cref="health"/> it breaks when that is used up (<see cref="breakEffect"/>, <see cref="Broken"/>).
    /// </summary>
    [AddComponentMenu("PXA/Samples/PXA Hit Target")]
    public sealed class PxaHitTarget : MonoBehaviour
    {
        public static readonly List<PxaHitTarget> All = new List<PxaHitTarget>();

        [Tooltip("The child that rocks. Empty = the first SpriteRenderer below.")]
        public Transform visual;
        public float pixelsPerUnit = 32;
        [Min(0.05f)] public float settle = 0.35f;

        [Tooltip("Where a blow lands on it, units above its feet.")]
        public float hitHeight = 0.8f;
        [Tooltip("Damage it takes before it breaks; 0 = never.")]
        [Min(0)] public int health;
        [Tooltip("Effect when it breaks (PxaVfxLibrary key).")]
        public string breakEffect = "fx_ground/splinters";

        [Tooltip("Effect of a blow on it instead of the blow's own (a guard); empty = the blow's.")]
        public string sparkInstead = "";

        public int Strikes { get; private set; }
        /// <summary>Struck: direction (1 = to the right), damage. Raised before it breaks.</summary>
        public event System.Action<int, int> Struck;
        public event System.Action Broken;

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

        public void Strike(int direction, float pixels, int damage = 1)
        {
            Strikes++;
            Struck?.Invoke(direction, damage);
            if (health > 0 && (health -= damage) <= 0)
            {
                PxaVfx.Play(breakEffect, transform.position, direction < 0);
                Broken?.Invoke();
                gameObject.SetActive(false);
                return;
            }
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
