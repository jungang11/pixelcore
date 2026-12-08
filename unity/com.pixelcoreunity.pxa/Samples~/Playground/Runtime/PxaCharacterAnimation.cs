using System;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Plays the clips PXA generated for a character (<c>&lt;id&gt;__&lt;anim&gt;__&lt;view&gt;.anim</c>, referenced as assets, never
    /// edited) without an AnimatorController: one clip at a time through a tiny PlayableGraph on this object's Animator.
    /// Switching between walk and run (or between views while moving) keeps the foot phase, so a gait change does not
    /// restart the step. The side view is drawn facing right; facing left flips the SpriteRenderer (spec
    /// <c>facing.flip: "runtime"</c>). Raises <see cref="Footstep"/> when a foot touches the ground.
    /// </summary>
    [RequireComponent(typeof(Animator), typeof(SpriteRenderer))]
    [AddComponentMenu("PXA/Samples/PXA Character Animation")]
    public sealed class PxaCharacterAnimation : MonoBehaviour
    {
        [Serializable]
        public struct ViewClips
        {
            public AnimationClip front, side, back;

            /// <summary>The clip of a view, falling back to side, then front.</summary>
            public AnimationClip Get(PxaView v)
            {
                var c = v == PxaView.Front ? front : v == PxaView.Back ? back : side;
                return c != null ? c : side != null ? side : front;
            }
        }

        public ViewClips idle, walk, run;

        [Tooltip("Clip phases (0..1) at which a foot touches the ground in the walk clips (12 frames: frames 0 and 6).")]
        public Vector2 walkContacts = new Vector2(0f, 0.5f);
        [Tooltip("Clip phases (0..1) at which a foot touches the ground in the run clips (8 frames: frames 1 and 5).")]
        public Vector2 runContacts = new Vector2(0.125f, 0.625f);

        /// <summary>A foot touched the ground (gait, view). Not raised while idle.</summary>
        public event Action<PxaGait, PxaView> Footstep;

        public AnimationClip CurrentClip => m_Clip;
        public PxaGait CurrentGait => m_Gait;
        public PxaView CurrentView => m_View;

        /// <summary>Phase (0..1) of the playing clip.</summary>
        public float Phase => m_Clip != null && m_Clip.length > 0 && m_Playable.IsValid()
            ? PxaCharacterMotion.Frac((float)(m_Playable.GetTime() / m_Clip.length)) : 0;

        SpriteRenderer m_Renderer;
        PlayableGraph m_Graph;
        AnimationPlayableOutput m_Output;
        AnimationClipPlayable m_Playable;
        AnimationClip m_Clip;
        PxaGait m_Gait;
        PxaView m_View;
        float m_LastPhase;

        void OnEnable()
        {
            m_Renderer = GetComponent<SpriteRenderer>();
            var animator = GetComponent<Animator>();
            if (animator.runtimeAnimatorController != null)
                Debug.LogWarning($"[PXA] {name}: PxaCharacterAnimation drives the sprite; the Animator's controller is not used", this);
            animator.runtimeAnimatorController = null;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            m_Graph = PlayableGraph.Create(name + ".PxaCharacterAnimation");
            m_Graph.SetTimeUpdateMode(DirectorUpdateMode.GameTime);
            m_Output = AnimationPlayableOutput.Create(m_Graph, "sprite", animator);
            m_Graph.Play();
            m_Clip = null;
            Play(PxaGait.Idle, m_View, m_Renderer.flipX, 1);
        }

        void OnDisable()
        {
            if (m_Graph.IsValid()) m_Graph.Destroy();
            m_Clip = null;
        }

        /// <summary>Plays the clip for a gait and view at a playback rate; the same clip keeps playing (only the rate changes).</summary>
        public void Play(PxaGait gait, PxaView view, bool facesLeft, float rate)
        {
            if (!m_Graph.IsValid()) return;
            m_Renderer.flipX = PxaCharacterMotion.FlipX(view, facesLeft);
            var set = gait == PxaGait.Run ? run : gait == PxaGait.Walk ? walk : idle;
            var clip = set.Get(view);
            if (clip == null) return;
            if (clip != m_Clip)
            {
                float phase = 0;
                // walk <-> run and view changes while moving keep the step; starting from idle starts on a contact
                if (gait != PxaGait.Idle)
                    phase = m_Gait != PxaGait.Idle && m_Clip != null
                        ? PxaCharacterMotion.MapPhase(Phase, Contact(m_Gait), Contact(gait))
                        : Contact(gait);
                var next = AnimationClipPlayable.Create(m_Graph, clip);
                next.SetApplyFootIK(false);
                next.SetTime(phase * clip.length);
                next.SetTime(phase * clip.length);   // twice: the previous time too, so the jump itself fires no clip events
                m_Output.SetSourcePlayable(next);
                if (m_Playable.IsValid()) m_Playable.Destroy();
                m_Playable = next;
                m_Clip = clip;
                m_LastPhase = phase;
                m_Graph.Evaluate();   // show the first frame now, not on the next update
            }
            m_Gait = gait;   // also when two gaits share a clip: the contacts follow the gait
            m_View = view;
            m_Playable.SetSpeed(Mathf.Max(0, rate));
        }

        float Contact(PxaGait g) => g == PxaGait.Run ? runContacts.x : walkContacts.x;

        void LateUpdate()
        {
            if (m_Clip == null || m_Gait == PxaGait.Idle) { m_LastPhase = Phase; return; }
            float p = Phase;
            var c = m_Gait == PxaGait.Run ? runContacts : walkContacts;
            if (Footstep != null && (PxaCharacterMotion.Crossed(m_LastPhase, p, c.x) || PxaCharacterMotion.Crossed(m_LastPhase, p, c.y)))
                Footstep(m_Gait, m_View);
            m_LastPhase = p;
        }
    }
}
