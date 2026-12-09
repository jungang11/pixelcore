using System.Collections.Generic;
using System.IO;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>
    /// Scene lights (M5, D-28; 07 §13). Fixture: Tests/Editor/Fixtures~/scene_lit = the synthetic 24x12 yard (static
    /// layers back, mid, front; ppu 16, 4 frames at 2 fps) with lights on: the lantern on front (flickers: frame 2 at
    /// half intensity) owns the lamp glass glow front__glow__lantern, the moon is in the air (play plane), the lit
    /// window on back is glow of no light (back__glow). Written by skills/pxa/test/scene-lights.test.mjs.
    /// </summary>
    public class PxaSceneLightsTests
    {
        const string Root = "Assets/__PxaSceneLightsTests__";
        const string Dir = Root + "/Lit";
        const string Manifest = Dir + "/yard.pxa.json";
        static readonly string[] Files = { "yard__back.png", "yard__back__glow.png", "yard__front.png", "yard__front__glow__lantern.png", "yard__mid.png" };

        [SetUp]
        public void SetUp()
        {
            PxaLog.ResetForTests();
            PxaSceneImport.ForceRenderer2D = true;
            if (AssetDatabase.IsValidFolder(Root)) AssetDatabase.DeleteAsset(Root);
            AssetDatabase.CreateFolder("Assets", "__PxaSceneLightsTests__");
            AssetDatabase.CreateFolder(Root, "Lit");
            foreach (var f in Files) File.Copy(PxaTestUtil.FixturePath("scene_lit/" + f), Dir + "/" + f);
            File.Copy(PxaTestUtil.FixturePath("scene_lit/yard.pxa.json"), Manifest);
            Import();
        }

        [TearDown]
        public void TearDown()
        {
            PxaSceneImport.ForceRenderer2D = null;
            AssetDatabase.DeleteAsset(Root);
            PxaLog.ResetForTests();
        }

        static void Import()
        {
            AssetDatabase.StartAssetEditing();
            try
            {
                foreach (var f in Files) if (File.Exists(Dir + "/" + f)) AssetDatabase.ImportAsset(Dir + "/" + f, ImportAssetOptions.ForceUpdate);
                AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            }
            finally { AssetDatabase.StopAssetEditing(); }
            Settle();
        }

        static PxaSceneImport.Report Settle()
        {
            PxaSceneImport.Report r = null;
            for (int i = 0; i < 4; i++)
            {
                r = PxaSceneImport.Sync(Manifest);
                if (r.State != "reimporting") break;
            }
            PxaSceneImport.Flush();
            return r;
        }

        static GameObject Prefab => AssetDatabase.LoadAssetAtPath<GameObject>(Dir + "/yard.prefab");
        static AnimationClip Clip => AssetDatabase.LoadAssetAtPath<AnimationClip>(Dir + "/yard__loop.anim");
        static Dictionary<string, object> Tree() => PxaTestUtil.LoadTree(Manifest);
        static List<object> Lights(Dictionary<string, object> tree) => (List<object>)tree["lights"];
        static Dictionary<string, object> Light(Dictionary<string, object> tree, string id)
        {
            foreach (var o in Lights(tree)) { var l = (Dictionary<string, object>)o; if ((string)l["id"] == id) return l; }
            throw new KeyNotFoundException(id);
        }

        static void Rewrite(Dictionary<string, object> tree)
        {
            PxaTestUtil.WriteManifest(Manifest, tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("built", Settle().State);
        }

#if PXA_URP
        static readonly bool Urp = true;
#else
        static readonly bool Urp = false;   // no URP: no Light2D anywhere
#endif
        /// <summary>Light2D state of a light (false when there is none, e.g. without URP).</summary>
        static bool L2On(PxaSceneLight l) => l.Light2D != null && l.Light2D.enabled;

        static long FileId(Object o)
        {
            Assert.IsTrue(AssetDatabase.TryGetGUIDAndLocalFileIdentifier(o, out string _, out long id));
            return id;
        }

        [Test]
        public void Manifest_ParsesLightsAndGlow()
        {
            var m = PxaSceneManifest.Load(Manifest);
            Assert.IsTrue(m.Ok, string.Join("; ", m.Errors));
            Assert.AreEqual("baked", m.Halo);
            Assert.AreEqual(2, m.Lights.Length);
            var lantern = m.Lights[0];
            Assert.AreEqual("lantern", lantern.Id);
            Assert.AreEqual("front", lantern.Layer);
            Assert.AreEqual("#ffb066", lantern.Srgb);
            Assert.IsTrue(lantern.Animated);
            Assert.AreEqual(3, lantern.Runs.Length);
            Assert.IsNull(m.Lights[1].Layer, "the moon is on the play plane");
            Assert.AreEqual(2, m.Glow.Length);
            Assert.IsNull(m.Glow[0].Light);
            Assert.AreEqual("lantern", m.Glow[1].Light);
            Assert.IsNull(PxaSceneManifest.Load(PxaTestUtil.FixturePath("scene/yard.pxa.json")).Lights, "a scene without lights");
        }

        [Test]
        public void Import_CreatesLightsAndGlowAtTheirPlaces()
        {
            var p = Prefab;
            var host = p.transform.Find(PxaSceneImport.LightsChild).GetComponent<PxaSceneLights>();
            Assert.IsNotNull(host);
            Assert.AreEqual(2, host.Lights.Count);
            var lantern = host.Get("lantern");
            Assert.AreEqual("lantern", lantern.name);
            Assert.AreEqual(2.2f, lantern.BakedIntensity, 1e-5f);
            Assert.AreEqual(40 / 16f, lantern.Radius, 1e-5f);
            Assert.AreEqual(new Vector3((21 - 12) / 16f, (6 - 8) / 16f, 0), lantern.transform.localPosition);
            Assert.AreEqual("front", lantern.Layer);
            // the glow: front/glow__lantern (the lantern's), back/glow (no light), additive glow material, off in edit mode
            var lg = p.transform.Find("front/glow__lantern").GetComponent<SpriteRenderer>();
            Assert.AreEqual(lg, lantern.Glow[0]);
            Assert.AreEqual("yard__front__glow__lantern", lg.sprite.name);
            Assert.AreEqual("PXA/Sprite Glow", lg.sharedMaterial.shader.name);
            Assert.IsFalse(lg.enabled, "glow is shown at run time only");
            int frontOrder = p.transform.Find("front/sprite").GetComponent<SpriteRenderer>().sortingOrder;
            Assert.AreEqual(frontOrder + 1, lg.sortingOrder, "just above its element");
            Assert.AreEqual(new Vector3((20 - 12) / 16f, (6 - 7) / 16f, 0), lg.transform.localPosition);
            Assert.AreEqual(p.transform.Find("back/glow").GetComponent<SpriteRenderer>(), host.SceneGlow[0]);
            // the light moves with its band: a parallax target with its rest position
            var par = p.GetComponent<PxaSceneParallax>();
            var entry = ((List<PxaSceneParallax.Layer>)new List<PxaSceneParallax.Layer>(par.Layers)).Find(l => l.id == "Lights/lantern");
            Assert.AreEqual(lantern.transform, entry.target);
            Assert.AreEqual((Vector2)lantern.transform.localPosition, entry.rest);
            Assert.AreEqual(Vector2.one, entry.parallax);
            // URP 2D Renderer: a point Light2D (lights lit sprites), PXA owns colour, intensity, outer radius
            if (Urp)
            {
                Assert.IsNotNull(lantern.Light2D);
                Assert.AreEqual("Light2D", lantern.Light2D.GetType().Name);
                Assert.IsFalse(L2On(lantern), "off in the prefab");
            }
            // the elements of the scene are unchanged (no light objects among them, same draw order)
            Assert.AreEqual(4, p.transform.childCount, "back, mid, front, Lights");
        }

        [Test]
        public void FlickeringLight_IsAnimatedByTheLoopClip()
        {
            Assert.IsNotNull(Clip, "a scene whose only change is a light still gets a loop clip");
            var it = AnimationUtility.GetEditorCurve(Clip, EditorCurveBinding.FloatCurve("Lights/lantern", typeof(PxaSceneLight), "m_ClipIntensity"));
            var on = AnimationUtility.GetEditorCurve(Clip, EditorCurveBinding.FloatCurve("Lights/lantern", typeof(PxaSceneLight), "m_ClipOn"));
            Assert.IsNotNull(it);
            Assert.IsNotNull(on);
            Assert.AreEqual(2.2f, it.Evaluate(0.25f), 1e-5f);
            Assert.AreEqual(1.1f, it.Evaluate(1.0f), 1e-5f);
            Assert.AreEqual(2.2f, it.Evaluate(1.5f), 1e-5f);
            Assert.AreEqual(1f, on.Evaluate(1.0f));
            Assert.IsNull(AnimationUtility.GetEditorCurve(Clip, EditorCurveBinding.FloatCurve("Lights/moon", typeof(PxaSceneLight), "m_ClipIntensity")), "a steady light has no curve");
        }

        [Test]
        public void Regeneration_KeepsObjectsAndYourSettings()
        {
            var p = Prefab;
            long lightId = FileId(p.transform.Find("Lights/lantern").gameObject);
            long compId = FileId(p.transform.Find("Lights/lantern").GetComponent<PxaSceneLight>());
            long glowId = FileId(p.transform.Find("front/glow__lantern").GetComponent<SpriteRenderer>());
            long l2Id = Urp ? FileId(p.transform.Find("Lights/lantern").GetComponent<PxaSceneLight>().Light2D) : 0;
            // your settings: dimmer, flickering, a child, the scene switch off
            var contents = PrefabUtility.LoadPrefabContents(Dir + "/yard.prefab");
            var c = contents.transform.Find("Lights/lantern").GetComponent<PxaSceneLight>();
            c.intensityScale = 0.5f;
            c.flicker = 0.3f;
            new GameObject("mine").transform.SetParent(c.transform, false);
            contents.transform.Find("Lights").GetComponent<PxaSceneLights>().glow = PxaSceneLights.GlowMode.On;
            PrefabUtility.SaveAsPrefabAsset(contents, Dir + "/yard.prefab");
            PrefabUtility.UnloadPrefabContents(contents);

            // a spec change: the lantern is brighter and moved 1 px
            var tree = Tree();
            var l = Light(tree, "lantern");
            l["intensity"] = 3.0;
            ((List<object>)l["at"])[0] = 20.0;
            Rewrite(tree);

            p = Prefab;
            var t = p.transform.Find("Lights/lantern");
            Assert.AreEqual(lightId, FileId(t.gameObject), "light object fileID");
            Assert.AreEqual(compId, FileId(t.GetComponent<PxaSceneLight>()), "light component fileID");
            Assert.AreEqual(glowId, FileId(p.transform.Find("front/glow__lantern").GetComponent<SpriteRenderer>()), "glow renderer fileID");
            if (Urp) Assert.AreEqual(l2Id, FileId(t.GetComponent<PxaSceneLight>().Light2D), "Light2D fileID");
            var lc = t.GetComponent<PxaSceneLight>();
            Assert.AreEqual(3f, lc.BakedIntensity, 1e-5f, "baked data rewritten");
            Assert.AreEqual((20 - 12) / 16f, t.localPosition.x, 1e-6f, "place rewritten");
            Assert.AreEqual(0.5f, lc.intensityScale, "your scale kept");
            Assert.AreEqual(0.3f, lc.flicker, "your flicker kept");
            Assert.IsNotNull(t.Find("mine"), "your child kept");
            Assert.AreEqual(PxaSceneLights.GlowMode.On, p.transform.Find("Lights").GetComponent<PxaSceneLights>().glow, "your glow mode kept");
        }

        [Test]
        public void RemovedLight_IsDeactivated_AndLightsOff_DeactivatesAll()
        {
            long moonId = FileId(Prefab.transform.Find("Lights/moon").gameObject);
            var tree = Tree();
            Lights(tree).Remove(Light(tree, "moon"));
            Rewrite(tree);
            var moon = Prefab.transform.Find("Lights/moon");
            Assert.IsNotNull(moon, "never deleted");
            Assert.IsFalse(moon.gameObject.activeSelf);
            Assert.AreEqual(moonId, FileId(moon.gameObject));
            Assert.AreEqual(1, Prefab.transform.Find("Lights").GetComponent<PxaSceneLights>().Lights.Count);
            // and back: the same object again
            File.Copy(PxaTestUtil.FixturePath("scene_lit/yard.pxa.json"), Manifest, true);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("built", Settle().State);
            Assert.IsTrue(Prefab.transform.Find("Lights/moon").gameObject.activeSelf);
            Assert.AreEqual(moonId, FileId(Prefab.transform.Find("Lights/moon").gameObject));
            // a manifest without lights (the spec turned them off): the scene as baked, nothing deleted
            tree = Tree();
            tree.Remove("lights"); tree.Remove("glow"); tree.Remove("halo");
            Rewrite(tree);
            Assert.IsFalse(Prefab.transform.Find("Lights").gameObject.activeSelf);
            Assert.IsFalse(Prefab.transform.Find("front/glow__lantern").gameObject.activeSelf);
            Assert.IsFalse(Prefab.transform.Find("back/glow").gameObject.activeSelf);
        }

        [Test]
        public void YourObjectsNamedLikePxas_AreNeverTouched()
        {
            // a "glow" sprite of yours under an element without PXA glow: kept active when the lights go away
            var contents = PrefabUtility.LoadPrefabContents(Dir + "/yard.prefab");
            var mine = new GameObject("glow");
            mine.AddComponent<SpriteRenderer>();
            mine.transform.SetParent(contents.transform.Find("mid"), false);
            PrefabUtility.SaveAsPrefabAsset(contents, Dir + "/yard.prefab");
            PrefabUtility.UnloadPrefabContents(contents);
            var tree = Tree();
            tree.Remove("lights"); tree.Remove("glow"); tree.Remove("halo");
            Rewrite(tree);
            Assert.IsTrue(Prefab.transform.Find("mid/glow").gameObject.activeSelf, "your glow object stays");
            Assert.IsFalse(Prefab.transform.Find("back/glow").gameObject.activeSelf, "PXA's glow is deactivated");

            // a scene whose prefab has a "Lights" child of yours: PXA leaves it alone and imports no lights
            File.Copy(PxaTestUtil.FixturePath("scene_lit/yard.pxa.json"), Manifest, true);
            contents = PrefabUtility.LoadPrefabContents(Dir + "/yard.prefab");
            Object.DestroyImmediate(contents.transform.Find("Lights").gameObject);
            var user = new GameObject("Lights");
            user.transform.SetParent(contents.transform, false);
            user.transform.localPosition = new Vector3(1, 2, 0);
            PrefabUtility.SaveAsPrefabAsset(contents, Dir + "/yard.prefab");
            PrefabUtility.UnloadPrefabContents(contents);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("built", Settle().State);
            var t = Prefab.transform.Find("Lights");
            Assert.IsNull(t.GetComponent<PxaSceneLights>());
            Assert.AreEqual(new Vector3(1, 2, 0), t.localPosition);
            Assert.AreEqual(0, t.childCount);
        }

        [Test]
        public void NoRenderer2D_NoLight2D_ButLightsAndGlow()
        {
            PxaSceneImport.ForceRenderer2D = false;
            var contents = PrefabUtility.LoadPrefabContents(Dir + "/yard.prefab");
            Object.DestroyImmediate(contents.transform.Find("Lights/moon").gameObject);
            PrefabUtility.SaveAsPrefabAsset(contents, Dir + "/yard.prefab");
            PrefabUtility.UnloadPrefabContents(contents);
            Assert.AreEqual("built", Settle().State);
            var moon = Prefab.transform.Find("Lights/moon").GetComponent<PxaSceneLight>();
            Assert.IsNull(moon.Light2D, "the Universal renderer gets no Light2D");
            if (Urp) Assert.IsNotNull(Prefab.transform.Find("Lights/lantern").GetComponent<PxaSceneLight>().Light2D, "an existing Light2D is kept");
        }

#if PXA_URP
        [Test]
        public void StretchedPool_IsAFreeformCapsule_RoundIsAPoint()
        {
            // the lantern's pool low and wide (aspect 0.4): half width = radius 40 px, half height 16 px
            var tree = Tree();
            Light(tree, "lantern")["aspect"] = 0.4;
            Rewrite(tree);
            var l2 = (UnityEngine.Rendering.Universal.Light2D)Prefab.transform.Find("Lights/lantern").GetComponent<PxaSceneLight>().Light2D;
            Assert.AreEqual(UnityEngine.Rendering.Universal.Light2D.LightType.Freeform, l2.lightType);
            float r = 40 / 16f;
            Assert.AreEqual(r * 0.4f, l2.shapeLightFalloffSize, 1e-4f, "falloff = the short half axis");
            float maxX = 0, maxY = 0;
            foreach (var v in l2.shapePath) { maxX = Mathf.Max(maxX, Mathf.Abs(v.x)); maxY = Mathf.Max(maxY, Mathf.Abs(v.y)); }
            Assert.AreEqual(r - r * 0.4f, maxX, 1e-4f, "core + falloff reach the half width");
            Assert.Less(maxY, r * 0.4f * 0.1f, "a thin core");
            Assert.AreEqual(r, l2.pointLightOuterRadius, 1e-4f);
            // round again: back to a point light, the same component
            long id = FileId(l2);
            Light(tree, "lantern").Remove("aspect");
            Rewrite(tree);
            l2 = (UnityEngine.Rendering.Universal.Light2D)Prefab.transform.Find("Lights/lantern").GetComponent<PxaSceneLight>().Light2D;
            Assert.AreEqual(UnityEngine.Rendering.Universal.Light2D.LightType.Point, l2.lightType);
            Assert.AreEqual(id, FileId(l2));
            Assert.AreEqual(1f, PxaSceneManifest.Load(Manifest).Lights[0].Aspect);
        }

        [Test]
        public void BloomProfile_OnlyAboveLdr()
        {
            string p = PxaGlowBloom.CreateProfile(Dir + "/PxaGlowBloom.asset");
            Assert.AreEqual(Dir + "/PxaGlowBloom.asset", p);
            var all = AssetDatabase.LoadAllAssetsAtPath(p);
            var profile = AssetDatabase.LoadAssetAtPath<UnityEngine.Rendering.VolumeProfile>(p);
            Assert.IsTrue(profile.TryGet<UnityEngine.Rendering.Universal.Bloom>(out var bloom), "a Bloom override in the profile");
            Assert.IsTrue(System.Array.IndexOf(all, bloom) >= 0, "saved inside the profile asset");
            Assert.AreEqual(PxaGlowBloom.Threshold, bloom.threshold.value, 1e-6f);
            Assert.IsTrue(bloom.threshold.overrideState);
            Assert.IsTrue(bloom.intensity.overrideState);
            // URP: linear threshold t = GammaToLinear(threshold), soft knee from t/2: every LDR px (max 1) contributes 0
            Assert.Greater(Mathf.GammaToLinearSpace(PxaGlowBloom.Threshold) * 0.5f, 1f);
            Assert.AreEqual(Dir + "/PxaGlowBloom 1.asset", PxaGlowBloom.CreateProfile(Dir + "/PxaGlowBloom.asset"), "never overwrites");
        }
#endif

        [Test]
        public void Runtime_SwitchesScalesAndFlickers()
        {
            var go = (GameObject)PrefabUtility.InstantiatePrefab(Prefab);
            try
            {
                var host = go.transform.Find("Lights").GetComponent<PxaSceneLights>();
                var lantern = host.Get("lantern");
                var glow = lantern.Glow[0];
                Assert.IsFalse(glow.enabled, "the prefab is as baked");
                Assert.IsFalse(L2On(lantern), "the Light2D is off in the prefab");
                host.glow = PxaSceneLights.GlowMode.On;
                host.ApplyNow(0);
                Assert.IsTrue(glow.enabled);
                Assert.AreEqual(1f, lantern.Factor, 1e-5f);
                Assert.IsFalse(L2On(lantern), "Light2D stays off unless light2D is on (it would change every lit sprite)");
                host.light2D = true;
                host.ApplyNow(0);
                Assert.AreEqual(Urp, L2On(lantern));
                host.SetIntensityScale(0.5f);
                host.ApplyNow(0);
                Assert.AreEqual(0.5f, lantern.Factor, 1e-5f);
                Assert.IsTrue(host.SetLightOn("lantern", false));
                Assert.IsFalse(host.SetLightOn("nope", false));
                host.ApplyNow(0);
                Assert.IsFalse(glow.enabled, "a light that is off hides its glow");
                Assert.IsFalse(L2On(lantern));
                Assert.IsTrue(host.SceneGlow[0].enabled, "glow of no light stays");
                host.SetLightsOn(false);
                host.ApplyNow(0);
                Assert.IsFalse(host.SceneGlow[0].enabled, "all off = the scene as baked");
                host.SetLightsOn(true);
                host.SetLightOn("lantern", true);
                host.SetIntensityScale(1);
                lantern.flicker = 0.5f;
                var seen = new HashSet<float>();
                for (int i = 0; i < 20; i++) { float v = lantern.FlickerAt(i * 0.37f); Assert.That(v, Is.InRange(0.5f, 1.5f)); seen.Add(Mathf.Round(v * 100)); }
                Assert.Greater(seen.Count, 5, "it flickers");
                Assert.AreEqual(lantern.FlickerAt(1.23f), lantern.FlickerAt(1.23f), "deterministic");
                host.glow = PxaSceneLights.GlowMode.Off;
                host.ApplyNow(0);
                Assert.IsFalse(glow.enabled);
            }
            finally { Object.DestroyImmediate(go); }
        }
    }
}
