using System;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples.Editor
{
    /// <summary>Puts <see cref="PxaActionController"/> on a hero whose sheet has the action clips (<c>jump</c>, <c>dash</c>, <c>attack</c>, …).</summary>
    public static class PxaActionSetup
    {
        /// <param name="clip">(animation, view) → the clip, or null when the sheet has none.</param>
        /// <returns>false (nothing added) when the hero has neither a jump nor an attack.</returns>
        public static bool Attach(PxaPlayerController hero, PxaFollowCamera follow, Transform container, Func<string, string, AnimationClip> clip, Material effects)
        {
            AnimationClip Side(string a) => clip(a, "side");
            PxaCharacterAnimation.ViewClips Views(string a) => new PxaCharacterAnimation.ViewClips { front = clip(a, "front"), side = clip(a, "side"), back = clip(a, "back") };
            if (Side("jump") == null && Side("attack") == null) return false;
            var c = hero.gameObject.AddComponent<PxaActionController>();
            c.controller = hero;
            c.character = hero.character;
            c.follow = follow;
            c.shadow = hero.visual != null ? hero.visual.Find("Shadow") : null;
            c.container = container;
            c.effectMaterial = effects;
            c.stop = Side("stop"); c.turn = Side("turn"); c.jump = Side("jump"); c.fall = Side("fall"); c.land = Side("land");
            c.flip = Side("flip"); c.dash = Side("dash"); c.roll = Side("roll");
            // the seconds are the strike keys of the example hero's clips (30 fps)
            c.combo = new[]
            {
                new PxaActionController.Blow { clips = Views("attack"), hitAt = 7 / 30f, lunge = 4.5f, reach = 2.1f, hitStop = 0.055f, shake = 2, arc = "fx_slash/cut", spark = "fx_hit/light", damage = 1 },
                new PxaActionController.Blow { clips = Views("attack2"), hitAt = 6 / 30f, lunge = 4.5f, reach = 2.1f, hitStop = 0.055f, shake = 2, arc = "fx_slash/rise", spark = "fx_hit/light", damage = 1 },
                new PxaActionController.Blow { clips = Views("attack3"), hitAt = 8 / 30f, lunge = 11f, reach = 2.7f, hitStop = 0.11f, shake = 4, arc = "fx_slash/thrust", spark = "fx_hit/heavy", damage = 2 },
            };
            c.airBlow = new PxaActionController.Blow { clips = Views("attack_air"), hitAt = 4 / 30f, reach = 2.1f, hitStop = 0.06f, shake = 2, arc = "fx_slash/air", spark = "fx_hit/light", damage = 1 };
            return true;
        }
    }
}
