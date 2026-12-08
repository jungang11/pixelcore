using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// A standing character: plays its idle clip in its rest view, turns side-on to look at the player while the player
    /// is near (<see cref="PxaMapRules.Notices"/>), and goes back to its rest view a moment after the player has left.
    /// Uses <see cref="PxaCharacterAnimation"/> like the player; its feet are a static collider the player walks around.
    /// </summary>
    [AddComponentMenu("PXA/Samples/PXA NPC")]
    public sealed class PxaNpc : MonoBehaviour
    {
        public PxaCharacterAnimation character;
        [Tooltip("The player to look at. Empty = the first PxaPlayerController found.")]
        public Transform player;
        public PxaView restView = PxaView.Front;
        public bool restFacesLeft;
        [Tooltip("How near the player must come to be looked at (world units across; into the picture × depth scale).")]
        [Min(0)] public float noticeRadius = 2.5f;
        [Range(0.2f, 1)] public float depthScale = 0.7f;
        [Tooltip("Seconds after the player has left before turning back to the rest view.")]
        [Min(0)] public float returnAfter = 1.5f;

        public bool Looking { get; private set; }
        public PxaView View { get; private set; }
        public bool FacesLeft { get; private set; }

        float m_Away;

        void OnEnable()
        {
            if (player == null)
            {
                var pc = FindAnyObjectByType<PxaPlayerController>();
                if (pc != null) player = pc.transform;
            }
            View = restView;
            FacesLeft = restFacesLeft;
            Looking = false;
            m_Away = 0;
        }

        void Update()
        {
            if (character == null) return;
            Vector2 me = transform.position;
            if (player != null && PxaMapRules.Notices(me, player.position, noticeRadius, depthScale))
            {
                Looking = true;
                m_Away = 0;
                View = PxaView.Side;
                FacesLeft = PxaMapRules.FacesLeftTowards(me, player.position, FacesLeft);
            }
            else if (Looking)
            {
                m_Away += Time.deltaTime;
                if (m_Away >= returnAfter)
                {
                    Looking = false;
                    View = restView;
                    FacesLeft = restFacesLeft;
                }
            }
            character.Play(PxaGait.Idle, View, FacesLeft, 1);
        }
    }
}
