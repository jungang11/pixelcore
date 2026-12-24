using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// A small dust puff where a foot lands (the <see cref="PxaCharacterAnimation.Footstep"/> event), played by
    /// <see cref="PxaVfx"/>, blown against the direction of travel. By default only when running.
    /// </summary>
    [AddComponentMenu("PXA/Samples/PXA Foot Dust")]
    public sealed class PxaFootDust : MonoBehaviour
    {
        public PxaCharacterAnimation character;
        public PxaPlayerController controller;
        public bool whenWalking;
        public bool whenRunning = true;
        [Tooltip("PxaVfxLibrary key.")]
        public string effect = "fx_dust/step";
        public float pixelsPerUnit = 32;

        void OnEnable()
        {
            if (character == null) character = GetComponentInChildren<PxaCharacterAnimation>();
            if (controller == null) controller = GetComponent<PxaPlayerController>();
            if (character != null) character.Footstep += OnStep;
        }

        void OnDisable() { if (character != null) character.Footstep -= OnStep; }

        void OnStep(PxaGait gait, PxaView view)
        {
            if (gait == PxaGait.Run ? !whenRunning : !whenWalking) return;
            Vector2 at = transform.position;
            // just behind the character standing on the same row (+1 px further up the ground); drawn going back from a run to the right
            PxaVfx.Play(effect, at, controller != null && controller.Velocity.x < 0, PxaCharacterMotion.SortingOrderFor(at.y + 1f / pixelsPerUnit, pixelsPerUnit));
        }
    }
}
