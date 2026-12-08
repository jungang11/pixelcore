using UnityEngine;
#if ENABLE_INPUT_SYSTEM && PXA_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Walks a PXA character over the ground of a scene: left / right along it, up / down into the picture (8
    /// directions, depth foreshortened), Shift to run. Keys: WASD or the arrows; a gamepad's left stick / d-pad and
    /// west button or right trigger. Uses the Input System when the project has it active, else the legacy Input Manager.
    ///
    /// Speeds: a walk or run clip played at rate 1 moves the planted foot <see cref="walkClipSpeed"/> /
    /// <see cref="runClipSpeed"/> per second (measured from the sheet). The character moves at <see cref="walkSpeed"/> /
    /// <see cref="runSpeed"/>; with <see cref="matchAnimationSpeed"/> the clip plays faster or slower by the same factor,
    /// so the stride per cycle stays matched and the feet do not slide more. The body (Rigidbody2D, no gravity) moves
    /// in float; <see cref="visual"/> (the SpriteRenderer child) is snapped to whole scene pixels every frame, so the
    /// hero and the pixel-snapped scene never drift against each other by a fraction of a pixel.
    /// </summary>
    [RequireComponent(typeof(Rigidbody2D))]
    [AddComponentMenu("PXA/Samples/PXA Player Controller")]
    public sealed class PxaPlayerController : MonoBehaviour
    {
        [Tooltip("The character's clip player (on the visual child).")]
        public PxaCharacterAnimation character;
        [Tooltip("Child that holds the sprite; snapped to whole pixels. Empty = the character's transform.")]
        public Transform visual;
        [Tooltip("Pixels per unit of the scene and the sheet (the pixel grid to snap to).")]
        public float pixelsPerUnit = 32;

        [Header("Speeds (units per second)")]
        [Tooltip("Walk speed. Playground: 1.75 (1.4 × the drawn 1.25, user choice 2026-12-08: the walk felt slow); the walk clip " +
                 "then plays 1.4 × faster (cycle 0.71 s instead of 1.0 s) when Match Animation Speed is on.")]
        public float walkSpeed = 1.75f;
        [Tooltip("Run speed (hero64: the drawn run speed, so the run clip plays at rate 1).")]
        public float runSpeed = 4f;
        [Tooltip("The speed the walk clip was drawn for: its planted foot moves this fast at clip rate 1 (hero64 side walk: " +
                 "3.33 px per frame × 12 fps = 40 px/s = 1.25 u/s at 32 ppu).")]
        public float walkClipSpeed = 1.25f;
        [Tooltip("The speed the run clip was drawn for (hero64: about 9.8 px per frame × 13 fps ≈ 128 px/s = 4 u/s, measured in play mode).")]
        public float runClipSpeed = 4f;
        [Tooltip("Play the clips at speed / clip speed (walk 1.75 / 1.25 = 1.4×), so the stride per cycle matches the movement " +
                 "and the feet do not slide more at other speeds. Off: the clips play at rate 1 whatever the speed.")]
        public bool matchAnimationSpeed = true;
        [Tooltip("Speed into the picture relative to sideways (the ground plane is foreshortened).")]
        [Range(0.2f, 1)] public float depthScale = 0.7f;
        [Range(0, 0.5f)] public float deadZone = 0.15f;

        [Tooltip("Frame-locked: while an animation frame is held the sprite stays where it was when the frame began and moves on " +
                 "with the next frame, so the planted foot does not creep over the ground (the body, collider and camera still move " +
                 "smoothly; on screen the character steps forward once per frame while the camera glides). Off (default, user " +
                 "choice 2026-12-08): the sprite follows the body every frame.")]
        public bool frameLocked;

        [Header("Ground")]
        [Tooltip("Where the feet may go (world units).")]
        public Rect walkArea = new Rect(-9.5f, -5.5f, 19f, 1.5f);

        [Header("Idle")]
        [Tooltip("Seconds standing still before the character turns to face the camera (0 = never).")]
        public float faceCameraAfter = 6;

        [Header("Scripted input (tests, cut-scenes)")]
        [Tooltip("Use the values below instead of the devices.")]
        public bool scripted;
        public Vector2 scriptedMove;
        public bool scriptedRun;

        public PxaGait Gait { get; private set; }
        public PxaView View { get; private set; } = PxaView.Side;
        public bool FacesLeft { get; private set; }
        /// <summary>The velocity the character walks at (after the walk area and colliders), as animated.</summary>
        public Vector2 Velocity { get; private set; }

        Rigidbody2D m_Body;
        Vector2 m_Move;
        bool m_Run;
        float m_Still;
        PxaGait m_Wanted;          // the gait asked for (FixedUpdate keeps pushing even while a collider stops the body)
        Vector2 m_Commanded, m_LastPosition;
        Vector2Int m_Blocked;      // directions a collider stopped the body in during the last physics step
        bool m_Locked;             // frame-locked: the sprite's place is held for the current animation frame
        Vector2 m_LockedAt;
        Sprite m_LockedSprite;
        SpriteRenderer m_Renderer;

        void Awake()
        {
            m_Body = GetComponent<Rigidbody2D>();
            m_Body.gravityScale = 0;
            m_Body.freezeRotation = true;
            if (m_Body.interpolation == RigidbodyInterpolation2D.None) m_Body.interpolation = RigidbodyInterpolation2D.Interpolate;
            if (visual == null && character != null) visual = character.transform;
            m_LastPosition = m_Body.position;
            // no friction: pressed against a standing character or a prop while sidestepping, friction holds the feet
            // in place (the default material) and the character can stick on the corner
            if (s_NoFriction == null) s_NoFriction = new PhysicsMaterial2D("PxaNoFriction") { friction = 0, bounciness = 0 };
            foreach (var c in GetComponents<Collider2D>())
                if (c.sharedMaterial == null) c.sharedMaterial = s_NoFriction;
        }

        static PhysicsMaterial2D s_NoFriction;

        void Update()
        {
            ReadInput(out m_Move, out m_Run);
            var gait = PxaCharacterMotion.GaitFor(m_Move, m_Run, deadZone);
            m_Wanted = gait;
            var v = Vector2.zero;
            if (gait != PxaGait.Idle)
            {
                FacesLeft = PxaCharacterMotion.FacesLeft(m_Move, FacesLeft, deadZone);
                float s = gait == PxaGait.Run ? runSpeed : walkSpeed;
                var want = PxaCharacterMotion.Velocity(m_Move, gait, walkSpeed, runSpeed, depthScale);
                v = PxaCharacterMotion.ClampVelocity(m_Body.position, want, Mathf.Max(Time.deltaTime, 1e-4f), walkArea);
                v = PxaCharacterMotion.WithoutBlocked(v, m_Blocked);
                gait = PxaCharacterMotion.GaitAfterClamp(gait, want, v);
                // the view follows the motion that is left (pushing diagonally along an edge or a prop walks straight
                // along it); stopped at the edge or against a prop, the character stands and turns towards the input
                var moved = gait == PxaGait.Idle ? m_Move : new Vector2(v.x / s, v.y / (s * depthScale));
                View = PxaCharacterMotion.ViewFor(moved, View, deadZone);
                if (gait == PxaGait.Idle) v = Vector2.zero;
            }
            bool pressed = gait != PxaGait.Idle || m_Move.sqrMagnitude > deadZone * deadZone;
            Gait = gait;
            Velocity = v;
            if (!pressed)
            {
                m_Still += Time.deltaTime;
                if (faceCameraAfter > 0 && m_Still >= faceCameraAfter) View = PxaView.Front;
            }
            else m_Still = 0;
            if (character != null)
            {
                float clipSpeed = Gait == PxaGait.Run ? runClipSpeed : walkClipSpeed;
                float rate = matchAnimationSpeed ? PxaCharacterMotion.PlaybackRate(View, Velocity, clipSpeed, depthScale) : 1;
                character.Play(Gait, View, FacesLeft, rate);
            }
        }

        void FixedUpdate()
        {
            var pos = m_Body.position;
            m_Blocked = PxaCharacterMotion.Blocked(m_Commanded, (pos - m_LastPosition) / Time.fixedDeltaTime);
            var v = PxaCharacterMotion.Velocity(m_Move, m_Wanted, walkSpeed, runSpeed, depthScale);
            m_Commanded = PxaCharacterMotion.ClampVelocity(pos, v, Time.fixedDeltaTime, walkArea);
            m_Body.linearVelocity = m_Commanded;
            m_LastPosition = pos;
        }

        void LateUpdate()
        {
            if (visual == null || visual == transform) return;
            Vector2 p = transform.position;
            if (frameLocked && Gait != PxaGait.Idle && character != null)
            {
                if (m_Renderer == null) m_Renderer = character.GetComponent<SpriteRenderer>();
                var frame = m_Renderer != null ? m_Renderer.sprite : null;
                // a new animation frame takes the body's place; a held frame keeps its place
                if (!m_Locked || frame != m_LockedSprite) { m_LockedAt = p; m_LockedSprite = frame; m_Locked = true; }
                p = m_LockedAt;
            }
            else m_Locked = false;
            var s = PxaCharacterMotion.Snap(p, pixelsPerUnit);
            visual.position = new Vector3(s.x, s.y, visual.position.z);
        }

        /// <summary>Puts the character at a place (clamped into the walk area), e.g. from a test or a door.</summary>
        public void Teleport(Vector2 position)
        {
            var p = PxaCharacterMotion.ClampPoint(position, walkArea);
            if (m_Body == null) m_Body = GetComponent<Rigidbody2D>();
            m_Body.position = p;
            m_Body.linearVelocity = Vector2.zero;
            m_Commanded = Vector2.zero; m_LastPosition = p; m_Blocked = Vector2Int.zero; m_Locked = false;
            transform.position = new Vector3(p.x, p.y, transform.position.z);
        }

        /// <summary>Stands in profile facing left or right (e.g. into a map after a door), as if idle after a walk.</summary>
        public void Face(bool left)
        {
            FacesLeft = left;
            View = PxaView.Side;
            m_Still = 0;
            if (character != null) character.Play(PxaGait.Idle, View, FacesLeft, 1);
        }

#if !(ENABLE_INPUT_SYSTEM && PXA_INPUT_SYSTEM) && !ENABLE_LEGACY_INPUT_MANAGER
        static bool s_NoInputWarned;
#endif

        void ReadInput(out Vector2 move, out bool run)
        {
            if (scripted) { move = scriptedMove; run = scriptedRun; return; }
            move = Vector2.zero; run = false;
#if ENABLE_INPUT_SYSTEM && PXA_INPUT_SYSTEM
            var k = Keyboard.current;
            if (k != null)
            {
                move.x = (k.dKey.isPressed || k.rightArrowKey.isPressed ? 1 : 0) - (k.aKey.isPressed || k.leftArrowKey.isPressed ? 1 : 0);
                move.y = (k.wKey.isPressed || k.upArrowKey.isPressed ? 1 : 0) - (k.sKey.isPressed || k.downArrowKey.isPressed ? 1 : 0);
                run = k.leftShiftKey.isPressed || k.rightShiftKey.isPressed;
            }
            var g = Gamepad.current;
            if (g != null)
            {
                var s = g.leftStick.ReadValue() + g.dpad.ReadValue();
                if (s.sqrMagnitude > move.sqrMagnitude) move = s;
                run |= g.buttonWest.isPressed || g.rightTrigger.isPressed;
            }
#elif ENABLE_LEGACY_INPUT_MANAGER
            move = new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
            run = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
#else
            if (!s_NoInputWarned)
            {
                s_NoInputWarned = true;
                Debug.LogWarning("[PXA] PxaPlayerController: no input backend (Input System package missing and the legacy Input Manager off); use 'scripted'");
            }
#endif
        }
    }
}
