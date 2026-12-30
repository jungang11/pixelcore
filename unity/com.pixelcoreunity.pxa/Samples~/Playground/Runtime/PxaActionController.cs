using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;
#if ENABLE_INPUT_SYSTEM && PXA_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Actions on top of <see cref="PxaPlayerController"/>: jump and a somersault in the air, dash, roll, a three-hit
    /// combo, an air slash, and the two moves between moves that make running feel smooth (braking, turning round).
    /// While an action runs, the walking controller and its clip player rest and this component moves the body and plays
    /// the clip. Presses are buffered and a blow can be left (into the next one, a roll, a dash, a jump) once it has
    /// landed. Feel: hit stop, whole-pixel camera shake, after-images; the arcs, sparks and dust are effects (<see cref="PxaVfx"/>).
    ///
    /// Keys: Space jump (again in the air: somersault), J or left mouse attack, K or right mouse roll, L or Left Ctrl dash.
    /// Gamepad: south jump, north attack, east roll, right shoulder dash. Any clip may be missing: that action is off.
    /// </summary>
    [DefaultExecutionOrder(10)]   // after the walking controller: it sees the gait of this frame
    [AddComponentMenu("PXA/Samples/PXA Action Controller")]
    public sealed class PxaActionController : MonoBehaviour
    {
        public enum Act { None, Stop, Turn, Jump, Fall, Flip, Land, Dash, Roll, Attack1, Attack2, Attack3, AirAttack, Hurt, Scene }

        [Serializable]
        public struct Blow
        {
            public PxaCharacterAnimation.ViewClips clips;
            [Tooltip("Seconds into the clip when the blade lands (hits, steps in); from here on the blow can be left.")]
            public float hitAt;
            [Tooltip("Step in, units per second at the hit.")]
            public float lunge;
            [Tooltip("Reach ahead of the feet, units.")]
            public float reach;
            [Tooltip("Seconds everything holds still on a hit.")]
            public float hitStop;
            [Tooltip("Camera shake on a hit, pixels.")]
            public float shake;
            [Tooltip("Effect of the sweep, played at the feet when the blade lands (PxaVfxLibrary key).")]
            public string arc;
            [Tooltip("Effect where a target is struck.")]
            public string spark;
            [Min(0)] public int damage;
        }

        public PxaPlayerController controller;
        public PxaCharacterAnimation character;
        public PxaFollowCamera follow;
        [Tooltip("The contact shadow: stays on the ground during a jump.")]
        public Transform shadow;
        [Tooltip("Parent of the after-images (the actors' SortingGroup object).")]
        public Transform container;
        public Material effectMaterial;

        [Header("Clips (side view)")]
        public AnimationClip stop;
        public AnimationClip turn, jump, fall, land, flip, dash, roll;
        [Header("Blows")]
        public Blow[] combo = new Blow[3];
        public Blow airBlow;

        [Header("Moves (units, seconds)")]
        public float jumpSpeed = 8.4f;
        public float gravity = 25;
        public float flipSpeed = 7.4f;
        [Tooltip("Gravity while falling (a jump that comes down faster than it goes up feels crisp).")]
        public float fallGravity = 32;
        public float airSpeed = 3.6f;
        public float dashSpeed = 12;
        public float rollSpeed = 6.4f;
        [Tooltip("Seconds between dashes.")]
        public float dashCooldown = 0.35f;
        [Tooltip("Feet this high pass over props and people (units).")]
        public float clearHeight = 0.55f;
        [Tooltip("Turn clip: seconds until the sprite is mirrored.")]
        public float turnMirrorAt = 0.125f;
        [Tooltip("A press this much too early still counts.")]
        public float buffer = 0.16f;
        public Color ghostColor = new Color(0.45f, 0.68f, 1f, 0.55f);

        /// <summary>The action now running.</summary>
        public Act Current { get; private set; }
        /// <summary>Height of the feet above the ground (units).</summary>
        public float Height => m_Height;
        /// <summary>A blow landed on a target.</summary>
        public event Action<Act> Hit;
        /// <summary>A blade arrives, whether it meets something or not.</summary>
        public event Action<Act, Blow> Swung;
        /// <summary>Seconds since the action began.</summary>
        public float ActTime => m_T;
        public bool FacesLeft => Current == Act.None ? controller.FacesLeft : m_Left;
        [Header("Cannot be hit (seconds into the move)")]
        public Vector2 rollSafe = new Vector2(0.04f, 0.34f);
        public Vector2 dashSafe = new Vector2(0, 0.18f);
        /// <summary>In the part of a roll or a dash in which nothing can hit.</summary>
        public bool Untouchable => Current == Act.Roll && m_T >= rollSafe.x && m_T <= rollSafe.y || Current == Act.Dash && m_T >= dashSafe.x && m_T <= dashSafe.y;

        const float Never = -100;
        Rigidbody2D m_Body;
        Collider2D m_Feet;
        SpriteRenderer m_Renderer;
        Animator m_Animator;
        PlayableGraph m_Graph;
        AnimationClipPlayable m_Playable;
        AnimationClip m_Clip;
        float m_T, m_Freeze, m_Height, m_Rise, m_DashReady, m_NextGhost;
        float m_WantJump = Never, m_WantAttack = Never, m_WantDash = Never, m_WantRoll = Never;
        Vector2 m_Vel;
        bool m_Left, m_FromLeft, m_Struck, m_Flipped, m_AirDashed;
        int m_AirBlows;                    // slashes since the feet left the ground
        PxaGait m_WasGait;
        bool m_WasLeft;
        PxaView m_View;
        readonly List<Ghost> m_Ghosts = new List<Ghost>();

        sealed class Ghost { public SpriteRenderer r; public float age, life; public Color c; }

        void OnEnable()
        {
            if (controller == null) controller = GetComponent<PxaPlayerController>();
            if (character == null) character = GetComponentInChildren<PxaCharacterAnimation>();
            m_Body = GetComponent<Rigidbody2D>();
            m_Feet = GetComponent<Collider2D>();
            m_Renderer = character.GetComponent<SpriteRenderer>();
            m_Animator = character.GetComponent<Animator>();
            if (container == null) container = transform.parent;
        }

        void OnDisable()
        {
            if (Current != Act.None) End();
            foreach (var g in m_Ghosts) if (g.r != null) Destroy(g.r.gameObject);
            m_Ghosts.Clear();
        }

        /// <summary>Thrown back by a blow (from the left = to the right): whatever was going on ends; in the air the fall goes on.</summary>
        public void Stagger(AnimationClip clip, int direction, float speed)
        {
            m_Left = direction > 0;
            m_View = PxaView.Side;
            Begin(Act.Hurt, clip);
            m_Vel = new Vector2(direction * speed, 0);
        }

        /// <summary>Plays a clip on the spot (kneeling, picking up, falling); it holds its last frame or repeats until <see cref="EndScene"/> or the next action.</summary>
        public void PlayScene(AnimationClip clip, bool left, bool loop = false)
        {
            m_Left = left;
            m_View = PxaView.Side;
            m_SceneLoop = loop;
            m_Vel = Vector2.zero;
            Begin(Act.Scene, clip);
        }

        public void EndScene() { if (Current == Act.Scene) End(); }
        bool m_SceneLoop;

        /// <summary>Asks for an action as its key would (tests, cut-scenes).</summary>
        public void Press(Act a)
        {
            float now = Time.time;
            if (a == Act.Jump) m_WantJump = now;
            else if (a == Act.Dash) m_WantDash = now;
            else if (a == Act.Roll) m_WantRoll = now;
            else if (a == Act.Attack1) m_WantAttack = now;
        }

        void Update()
        {
            // Menu presses must not enter or outlive the action buffer on the resume frame.
            if (Time.timeScale == 0 || Time.deltaTime == 0)
            {
                m_WantJump = m_WantAttack = m_WantDash = m_WantRoll = Never;
                return;
            }
            ReadKeys(out var move, out bool jumpHeld);
            float dt = Time.deltaTime;
            TickGhosts(dt);
            if (Current == Act.None) { Idle(move); return; }
            // a door takes the player (PxaMapSwitcher holds the controls): the action ends at once
            if (controller.scripted && Current != Act.Scene && !AllowScripted && m_Height <= 0) { End(); return; }
            if (m_Freeze > 0) { m_Freeze -= dt; return; }
            m_T += dt;
            Run(move, jumpHeld, dt);
            if (Current != Act.None) Show();
        }

        /// <summary>Tests: actions also run while the walking controller is scripted.</summary>
        public bool AllowScripted { get; set; }

        bool Want(ref float at)
        {
            if (!PxaActionRules.Buffered(at, Time.time, buffer)) return false;
            at = Never;
            return true;
        }

        void Idle(Vector2 move)
        {
            var gait = controller.Gait;
            bool left = controller.FacesLeft, ran = m_WasGait == PxaGait.Run;
            bool wasLeft = m_WasLeft;
            m_WasGait = gait; m_WasLeft = left;
            if (controller.scripted && !AllowScripted) return;
            m_Left = left;
            m_View = controller.View;
            m_Vel = controller.Velocity;
            if (TryActions()) return;
            if (ran && gait == PxaGait.Run && left != wasLeft && turn != null)
            {
                m_FromLeft = wasLeft;
                Begin(Act.Turn, turn);
                m_Vel = new Vector2((wasLeft ? -1 : 1) * controller.runSpeed, 0);
                Dust("dash", !wasLeft);
            }
            else if (ran && gait == PxaGait.Idle && move == Vector2.zero && controller.View == PxaView.Side && stop != null)
            {
                Begin(Act.Stop, stop);
                m_Vel = new Vector2((left ? -1 : 1) * controller.runSpeed * 0.9f, 0);
                Dust("dash", !left);
            }
        }

        /// <summary>Starts what was asked for and is possible now.</summary>
        bool TryActions()
        {
            bool air = m_Height > 0;
            if (dash != null && Time.time >= m_DashReady && !(air && m_AirDashed) && Want(ref m_WantDash))
            {
                Aim();
                m_DashReady = Time.time + dashCooldown;
                m_AirDashed = air;
                Begin(Act.Dash, dash);
                m_Rise = 0;
                m_Vel = new Vector2((m_Left ? -1 : 1) * dashSpeed, 0);
                if (!air) Dust("dash", m_Left);
                return true;
            }
            if (!air && roll != null && Want(ref m_WantRoll))
            {
                var d = Aim();
                Begin(Act.Roll, roll);
                m_Vel = new Vector2((m_Left ? -1 : 1) * rollSpeed, d.y * controller.runSpeed * controller.depthScale * 0.6f);
                Dust("dash", m_Left);
                return true;
            }
            if (jump != null && (!air || (!m_Flipped && flip != null)) && Want(ref m_WantJump))
            {
                if (air) { Aim(); m_Flipped = true; m_Rise = flipSpeed; Begin(Act.Flip, flip); }
                else { m_Flipped = m_AirDashed = false; m_AirBlows = 0; m_Rise = jumpSpeed; Begin(Act.Jump, jump); Dust("jump", m_Left); }
                return true;
            }
            // in the air a slash is finished before the next one starts, and a jump has only so many
            if (air && (m_AirBlows >= PxaActionRules.AirBlows || Current == Act.AirAttack && m_T < m_Clip.length * 0.8f)) return false;
            if (Want(ref m_WantAttack))
            {
                Aim();
                if (air) { if (airBlow.clips.side == null) return false; m_AirBlows++; return Strike(Act.AirAttack, airBlow); }
                int next = Current == Act.Attack1 ? 1 : Current == Act.Attack2 ? 2 : 0;
                if (next < combo.Length && combo[next].clips.side != null) return Strike(Act.Attack1 + next, combo[next]);
            }
            return false;
        }

        bool Strike(Act a, Blow b)
        {
            m_View = PxaView.Side;             // blows go sideways: the reach is read best in profile
            Begin(a, b.clips.side);
            m_Struck = false;
            if (a != Act.AirAttack) m_Vel = Vector2.zero;
            return true;
        }

        /// <summary>Turns to where the stick points before an action.</summary>
        Vector2 Aim()
        {
            ReadKeys(out var move, out _);
            if (Mathf.Abs(move.x) > controller.deadZone) { m_Left = move.x < 0; m_View = PxaView.Side; }
            return move;
        }

        void Begin(Act a, AnimationClip clip)
        {
            if (Current == Act.None) { controller.enabled = false; character.enabled = false; }
            if (!m_Graph.IsValid())
            {
                m_Graph = PlayableGraph.Create(name + ".PxaActionController");
                m_Graph.SetTimeUpdateMode(DirectorUpdateMode.Manual);
                AnimationPlayableOutput.Create(m_Graph, "sprite", m_Animator);
            }
            if (m_Playable.IsValid()) m_Playable.Destroy();
            m_Playable = AnimationClipPlayable.Create(m_Graph, clip);
            m_Graph.GetOutput(0).SetSourcePlayable(m_Playable);
            m_Clip = clip;
            m_T = 0;
            m_NextGhost = 0;
            Current = a;
            Show();
        }

        void Show()
        {
            bool side = m_Clip.name.EndsWith("__side", StringComparison.Ordinal);
            bool left = Current == Act.Turn && m_T < turnMirrorAt ? m_FromLeft : m_Left;
            m_Renderer.flipX = side && left;
            float t = Current == Act.Fall || Current == Act.Scene && m_SceneLoop ? Mathf.Repeat(m_T, m_Clip.length) : Mathf.Min(m_T, m_Clip.length - 0.001f);
            m_Playable.SetTime(t);
            m_Playable.SetTime(t);
            m_Graph.Evaluate();
        }

        void Run(Vector2 move, bool jumpHeld, float dt)
        {
            bool over = m_T >= m_Clip.length;
            switch (Current)
            {
                case Act.Stop:
                    m_Vel.x = PxaActionRules.Slide(m_Vel.x, 11, dt);
                    if (TryActions()) return;
                    if (over || move != Vector2.zero && m_T > 0.05f) End();
                    return;
                case Act.Turn:
                    if (m_T < turnMirrorAt) m_Vel.x = PxaActionRules.Slide(m_Vel.x, 14, dt);
                    else m_Vel.x = Mathf.MoveTowards(m_Vel.x, (m_Left ? -1 : 1) * controller.runSpeed, 40 * dt);
                    if (TryActions()) return;
                    if (over) End();
                    return;
                case Act.Scene:
                    m_Vel = Vector2.zero;
                    return;
                case Act.Hurt:
                    m_Vel.x = PxaActionRules.Slide(m_Vel.x, 9, dt);
                    if (m_Height > 0) PxaActionRules.Fall(ref m_Height, ref m_Rise, fallGravity, dt);
                    else if (m_T > m_Clip.length * 0.6f && TryActions()) return;
                    if (over) End();
                    return;
                case Act.Roll:
                    Ghosts(0.045f);
                    if (m_T > m_Clip.length * 0.72f) m_Vel = Vector2.Lerp(m_Vel, move * controller.runSpeed, 10 * dt);
                    if (m_T > m_Clip.length * 0.7f && TryActions()) return;
                    if (over) End();
                    return;
                case Act.Dash:
                    Ghosts(0.025f);
                    if (m_T > 0.13f) m_Vel.x = PxaActionRules.Slide(m_Vel.x, 9, dt);
                    if (m_T > 0.12f && TryActions()) return;
                    if (!over) return;
                    if (m_Height > 0) Begin(Act.Fall, fall != null ? fall : m_Clip); else End();
                    return;
                case Act.Land:
                    m_Vel.x = PxaActionRules.Slide(m_Vel.x, 12, dt);
                    if (TryActions()) return;
                    if (over || move != Vector2.zero && m_T > 0.07f) End();
                    return;
                case Act.Attack1: case Act.Attack2: case Act.Attack3:
                    var b = combo[Current - Act.Attack1];
                    if (!m_Struck && m_T >= b.hitAt) { m_Struck = true; m_Vel = new Vector2((m_Left ? -1 : 1) * b.lunge, 0); Land(b); }
                    m_Vel = m_Vel.normalized * PxaActionRules.Slide(m_Vel.magnitude, 9, dt);
                    if (m_Struck && Current == Act.Attack3 && m_Vel.magnitude > 2) Ghosts(0.03f);
                    if (m_Struck && m_T > b.hitAt + 0.07f && TryActions()) return;
                    if (over || m_Struck && m_T > b.hitAt + 0.3f && move != Vector2.zero) End();
                    return;
            }
            // in the air: jump, somersault, fall, air slash
            if (Current == Act.AirAttack && !m_Struck && m_T >= airBlow.hitAt) { m_Struck = true; m_Rise = PxaActionRules.AirLift(m_Rise, m_AirBlows - 1, 2.2f); Land(airBlow); }
            if (Current == Act.Flip) Ghosts(0.045f);
            if (m_Rise > 0 && !jumpHeld && Current == Act.Jump && m_T > 0.08f) m_Rise -= gravity * 1.6f * dt;     // a short press, a short jump
            var want = new Vector2(move.x * airSpeed, move.y * airSpeed * controller.depthScale * 0.7f);
            m_Vel = Vector2.MoveTowards(m_Vel, want, 16 * dt);
            if (Current != Act.AirAttack && Mathf.Abs(move.x) > controller.deadZone) m_Left = move.x < 0;
            if (PxaActionRules.Fall(ref m_Height, ref m_Rise, m_Rise > 0 ? gravity : fallGravity, dt))
            {
                Dust("land", false);
                if (land != null) Begin(Act.Land, land); else End();
                return;
            }
            if (TryActions()) return;
            if (fall != null && (Current == Act.Jump && m_Rise < -0.5f || (Current == Act.Flip || Current == Act.AirAttack) && over)) Begin(Act.Fall, fall);
        }

        /// <summary>The blade arrives: targets in reach are struck.</summary>
        void Land(Blow b)
        {
            bool any = false;
            Swung?.Invoke(Current, b);
            PxaVfx.Play(b.arc, FeetInAir, m_Left, FrontOrder, transform);
            for (int i = PxaHitTarget.All.Count - 1; i >= 0; i--)          // a target may leave the list when it breaks
            {
                var t = PxaHitTarget.All[i];
                if (!PxaActionRules.Reaches(transform.position, m_Left, t.transform.position, b.reach, 0.6f)) continue;
                any = true;
                PxaVfx.Play(string.IsNullOrEmpty(t.sparkInstead) ? b.spark : t.sparkInstead, (Vector2)t.transform.position + new Vector2(0, t.hitHeight + m_Height * 0.4f), m_Left, short.MaxValue - 1, null, true);
                t.Strike(m_Left ? -1 : 1, b.shake, b.damage);
            }
            if (!any) return;
            m_Freeze = b.hitStop;
            if (follow != null) follow.Shake(b.shake, 0.18f);
            Hit?.Invoke(Current);
        }

        void End()
        {
            if (m_Graph.IsValid()) m_Graph.Destroy();
            Current = Act.None;
            if (m_Feet != null) m_Feet.isTrigger = false;
            m_Height = m_Rise = m_Freeze = 0;
            m_Vel = Vector2.zero;
            if (shadow != null) { shadow.localPosition = Vector3.zero; shadow.localScale = Vector3.one; }
            controller.enabled = true;
            character.enabled = true;
            if (m_View == PxaView.Side) controller.Face(m_Left);
            m_WasGait = PxaGait.Idle;
            m_WasLeft = m_Left;
        }

        void FixedUpdate()
        {
            if (Current == Act.None) return;
            if (m_Feet != null) m_Feet.isTrigger = m_Height > clearHeight;     // over it, not against it
            m_Body.linearVelocity = m_Freeze > 0 ? Vector2.zero : PxaCharacterMotion.ClampVelocity(m_Body.position, m_Vel, Time.fixedDeltaTime, controller.walkArea);
        }

        void LateUpdate()
        {
            if (Current == Act.None) return;
            float ppu = controller.pixelsPerUnit;
            var ground = PxaCharacterMotion.Snap(transform.position, ppu);
            var v = controller.visual;
            v.position = new Vector3(ground.x, ground.y + Mathf.Round(m_Height * ppu) / ppu, v.position.z);
            if (shadow == null) return;
            shadow.position = new Vector3(ground.x, ground.y, shadow.position.z);
            shadow.localScale = Vector3.one * Mathf.Clamp(1 - m_Height * 0.28f, 0.5f, 1);
        }

        // ---- effects -------------------------------------------------------------------------------------------------
        Vector2 FeetInAir => (Vector2)transform.position + new Vector2(0, m_Height);
        /// <summary>Just in front of the character, inside its sorting group's parent.</summary>
        int FrontOrder => Order + 1;
        int Order => GetComponent<UnityEngine.Rendering.SortingGroup>() is { } s ? s.sortingOrder : 0;

        void Dust(string which, bool left) => PxaVfx.Play("fx_dust/" + which, transform.position, left, Order - 1);

        void Ghosts(float every)
        {
            if (m_T < m_NextGhost) return;
            m_NextGhost = m_T + every;
            var r = new GameObject("ghost") { hideFlags = HideFlags.DontSave }.AddComponent<SpriteRenderer>();
            r.transform.SetParent(container, false);
            r.transform.position = controller.visual.position;
            if (effectMaterial != null) r.sharedMaterial = effectMaterial;
            r.sprite = m_Renderer.sprite;
            r.flipX = m_Renderer.flipX;
            r.color = ghostColor;
            r.sortingOrder = Order - 1;
            m_Ghosts.Add(new Ghost { r = r, life = 0.22f, c = ghostColor });
        }

        void TickGhosts(float dt)
        {
            for (int i = m_Ghosts.Count - 1; i >= 0; i--)
            {
                var g = m_Ghosts[i];
                g.age += dt;
                float k = g.age / g.life;
                if (k >= 1) { Destroy(g.r.gameObject); m_Ghosts.RemoveAt(i); continue; }
                var c = g.c;
                c.a *= Mathf.Ceil((1 - k) * 3) / 3;     // three steps, no smooth fade
                g.r.color = c;
            }
        }

        // ---- input ---------------------------------------------------------------------------------------------------
        void ReadKeys(out Vector2 move, out bool jumpHeld)
        {
            move = controller.scripted ? controller.scriptedMove : Vector2.zero;
            jumpHeld = controller.scripted;
#if ENABLE_INPUT_SYSTEM && PXA_INPUT_SYSTEM
            if (controller.scripted) return;
            float now = Time.time;
            var k = Keyboard.current;
            if (k != null)
            {
                move.x = (k.dKey.isPressed || k.rightArrowKey.isPressed ? 1 : 0) - (k.aKey.isPressed || k.leftArrowKey.isPressed ? 1 : 0);
                move.y = (k.wKey.isPressed || k.upArrowKey.isPressed ? 1 : 0) - (k.sKey.isPressed || k.downArrowKey.isPressed ? 1 : 0);
                jumpHeld = k.spaceKey.isPressed;
                if (k.spaceKey.wasPressedThisFrame) m_WantJump = now;
                if (k.jKey.wasPressedThisFrame) m_WantAttack = now;
                if (k.kKey.wasPressedThisFrame) m_WantRoll = now;
                if (k.lKey.wasPressedThisFrame || k.leftCtrlKey.wasPressedThisFrame) m_WantDash = now;
            }
            var m = Mouse.current;
            if (m != null)
            {
                if (m.leftButton.wasPressedThisFrame) m_WantAttack = now;
                if (m.rightButton.wasPressedThisFrame) m_WantRoll = now;
            }
            var g = Gamepad.current;
            if (g != null)
            {
                var s = g.leftStick.ReadValue() + g.dpad.ReadValue();
                if (s.sqrMagnitude > move.sqrMagnitude) move = s;
                jumpHeld |= g.buttonSouth.isPressed;
                if (g.buttonSouth.wasPressedThisFrame) m_WantJump = now;
                if (g.buttonNorth.wasPressedThisFrame) m_WantAttack = now;
                if (g.buttonEast.wasPressedThisFrame) m_WantRoll = now;
                if (g.rightShoulder.wasPressedThisFrame) m_WantDash = now;
            }
            if (move.sqrMagnitude > 1) move.Normalize();
#endif
        }
    }
}
