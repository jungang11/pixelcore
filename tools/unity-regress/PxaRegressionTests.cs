// Regeneration regression (M4): run by tools/unity-regress.mjs in batchmode on a COPY of a Unity project, never on a
// project open in the Editor. Two passes:
//   Baseline  records the identity of every PXA output (sprite fileIDs, clip / prefab / controller GUIDs, importer keys,
//             every reference into the outputs from scenes, prefabs, controllers and clips), then adds what a user
//             adds: a curve on a PXA clip, a scene with a SpriteRenderer + Animator on a PXA sheet and an instance of a
//             PXA scene prefab with an added child.
//   (the runner changes specs and runs `pxa build` between the passes; Unity imports the new outputs at startup)
//   Verify    asserts that every identity is unchanged, the new outputs were applied, no reference broke, and the user
//             additions survived.
// The state lives in $PXA_REGRESS_DIR (state.json; plan.json from the runner). Without it both tests are ignored.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using NUnit.Framework;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEngine;
using Object = UnityEngine.Object;

namespace PixelcoreUnity.Pxa.Regression
{
    [Serializable] public class Entry { public string key; public string value; }

    [Serializable]
    public class Plan
    {
        public string outDir;                       // Assets/<unity.outDir>
        public List<string> sheets = new List<string>();   // changed sheets (characters, props)
        public List<string> scenes = new List<string>();   // changed scenes
    }

    [Serializable]
    public class State
    {
        public List<Entry> sprites = new List<Entry>();    // "<png path>|<sprite>" → "<guid>:<fileID>"
        public List<Entry> guids = new List<Entry>();      // generated asset path → GUID
        public List<Entry> keys = new List<Entry>();       // png path → importer userData (the applied manifest key)
        public List<Entry> files = new List<Entry>();      // png / manifest path → sha256 of the file
        public List<string> missing = new List<string>();  // references into the outputs that did not resolve
        public int references;
        public string userClip, userSprite, userController, userPrefab;
    }

    public class PxaRegressionTests
    {
        const string Dir = "Assets/__PxaRegress__", ScenePath = Dir + "/Regress.unity";
        static readonly Regex Ref = new Regex(@"\{fileID: (-?\d+), guid: ([0-9a-f]{32}), type: \d+\}");

        static string StateDir()
        {
            var d = Environment.GetEnvironmentVariable("PXA_REGRESS_DIR");
            if (string.IsNullOrEmpty(d) || !File.Exists(Path.Combine(d, "plan.json"))) Assert.Ignore("PXA_REGRESS_DIR is not set: run tools/unity-regress.mjs");
            return d;
        }

        static Plan LoadPlan(string d) => JsonUtility.FromJson<Plan>(File.ReadAllText(Path.Combine(d, "plan.json")));

        static string Sha(string path)
        {
            using (var s = SHA256.Create()) return BitConverter.ToString(s.ComputeHash(File.ReadAllBytes(path))).Replace("-", "").ToLowerInvariant();
        }

        static string Get(List<Entry> list, string key) => list.FirstOrDefault(e => e.key == key)?.value;

        /// <summary>every PXA output folder: one per manifest (sheet or scene)</summary>
        static List<(string dir, string id, bool scene)> Outputs(string outDir)
        {
            var list = new List<(string, string, bool)>();
            foreach (var man in Directory.GetFiles(outDir, "*.pxa.json", SearchOption.AllDirectories))
            {
                var p = man.Replace('\\', '/');
                string id = Path.GetFileName(p).Replace(".pxa.json", ""), text = File.ReadAllText(p);
                list.Add((Path.GetDirectoryName(p).Replace('\\', '/'), id, Regex.IsMatch(text, "\"format\"\\s*:\\s*\"pxa-scene\"")));
            }
            return list.OrderBy(x => x.Item2, StringComparer.Ordinal).ToList();
        }

        static IEnumerable<string> Pngs(string dir, string id, bool scene) =>
            scene ? Directory.GetFiles(dir, id + "__*.png").Select(p => p.Replace('\\', '/')).OrderBy(p => p, StringComparer.Ordinal)
                  : new[] { $"{dir}/{id}.png" }.Where(File.Exists);

        static Dictionary<string, long> SpriteIds(string png)
        {
            var d = new Dictionary<string, long>();
            foreach (var s in AssetDatabase.LoadAllAssetsAtPath(png).OfType<Sprite>())
                if (AssetDatabase.TryGetGUIDAndLocalFileIdentifier(s, out string _, out long id)) d[s.name] = id;
            return d;
        }

        /// <summary>the identity of every output: sprites, generated assets, importer keys, file hashes</summary>
        static void Record(State st, Plan plan)
        {
            foreach (var (dir, id, scene) in Outputs(plan.outDir))
            {
                foreach (var png in Pngs(dir, id, scene))
                {
                    string guid = AssetDatabase.AssetPathToGUID(png);
                    foreach (var kv in SpriteIds(png)) st.sprites.Add(new Entry { key = png + "|" + kv.Key, value = guid + ":" + kv.Value });
                    st.guids.Add(new Entry { key = png, value = guid });
                    st.keys.Add(new Entry { key = png, value = (AssetImporter.GetAtPath(png) as TextureImporter)?.userData ?? "" });
                    st.files.Add(new Entry { key = png, value = Sha(png) });
                }
                string man = $"{dir}/{id}.pxa.json";
                st.files.Add(new Entry { key = man, value = Sha(man) });
                foreach (var f in Directory.GetFiles(dir).Select(p => p.Replace('\\', '/')).Where(p => p.EndsWith(".anim") || p.EndsWith(".prefab") || p.EndsWith(".controller")))
                    st.guids.Add(new Entry { key = f, value = AssetDatabase.AssetPathToGUID(f) });
            }
        }

        /// <summary>
        /// Every {fileID, guid} in a scene, prefab, controller, clip or asset file that points into an output, checked
        /// against the objects that asset holds now. Returns the count; unresolved ones go to `missing`.
        /// </summary>
        static int ScanReferences(Plan plan, List<string> missing)
        {
            var outGuids = new HashSet<string>();
            foreach (var (dir, id, scene) in Outputs(plan.outDir))
                foreach (var f in Directory.GetFiles(dir).Where(p => !p.EndsWith(".meta"))) outGuids.Add(AssetDatabase.AssetPathToGUID(f.Replace('\\', '/')));
            var objects = new Dictionary<string, HashSet<long>>();
            HashSet<long> ObjectsOf(string guid)
            {
                if (objects.TryGetValue(guid, out var set)) return set;
                set = new HashSet<long>();
                string path = AssetDatabase.GUIDToAssetPath(guid);
                // a prefab instance names its source as {fileID: 100100000, guid: <prefab>}: the prefab asset itself
                if (path.EndsWith(".prefab") && AssetDatabase.LoadMainAssetAtPath(path) != null) set.Add(100100000);
                if (!string.IsNullOrEmpty(path))
                    foreach (var o in AssetDatabase.LoadAllAssetsAtPath(path))
                        if (o != null && AssetDatabase.TryGetGUIDAndLocalFileIdentifier(o, out string g, out long id) && g == guid) set.Add(id);
                return objects[guid] = set;
            }
            int n = 0;
            var exts = new[] { ".unity", ".prefab", ".controller", ".overrideController", ".anim", ".asset" };
            foreach (var file in Directory.GetFiles("Assets", "*", SearchOption.AllDirectories).Where(f => exts.Contains(Path.GetExtension(f))))
            {
                string text;
                try { text = File.ReadAllText(file); } catch { continue; }
                if (!text.StartsWith("%YAML")) continue;   // binary serialization: not scanned
                foreach (Match m in Ref.Matches(text))
                {
                    string guid = m.Groups[2].Value;
                    if (!outGuids.Contains(guid)) continue;
                    n++;
                    long fid = long.Parse(m.Groups[1].Value);
                    if (!ObjectsOf(guid).Contains(fid)) missing.Add($"{file.Replace('\\', '/')} → {AssetDatabase.GUIDToAssetPath(guid)} fileID {fid}");
                }
            }
            missing.Sort(StringComparer.Ordinal);
            return n;
        }

        [Test]
        public void Baseline()
        {
            string d = StateDir();
            var plan = LoadPlan(d);
            Assert.That(plan.sheets.Count + plan.scenes.Count, Is.GreaterThan(0), "the plan names no changed asset");
            var st = new State();
            Record(st, plan);
            foreach (var id in plan.sheets) Assert.IsNotNull(Get(st.guids, $"{plan.outDir}/{id}/{id}.png"), $"sheet {id} is not imported");
            foreach (var id in plan.scenes) Assert.IsNotNull(Get(st.guids, $"{plan.outDir}/{id}/{id}.prefab"), $"scene prefab {id} is not imported");

            if (!AssetDatabase.IsValidFolder(Dir)) AssetDatabase.CreateFolder("Assets", "__PxaRegress__");
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            if (plan.sheets.Count > 0)
            {
                // a user curve on a PXA clip (another path: PXA owns only its own binding), and a renderer + Animator
                string id = plan.sheets[0], dir = $"{plan.outDir}/{id}";
                string clipPath = Directory.GetFiles(dir, "*.anim").Select(p => p.Replace('\\', '/')).OrderBy(p => p, StringComparer.Ordinal).First();
                var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(clipPath);
                var sprites = AssetDatabase.LoadAllAssetsAtPath($"{dir}/{id}.png").OfType<Sprite>().OrderBy(s => s.name, StringComparer.Ordinal).ToList();
                var sprite = sprites[0];
                AnimationUtility.SetObjectReferenceCurve(clip, EditorCurveBinding.PPtrCurve("UserChild", typeof(SpriteRenderer), "m_Sprite"),
                    new[] { new ObjectReferenceKeyframe { time = 0, value = sprites[sprites.Count - 1] } });
                AnimationUtility.SetEditorCurve(clip, EditorCurveBinding.FloatCurve("UserChild", typeof(Transform), "m_LocalPosition.z"), AnimationCurve.Constant(0, 1, 2));
                EditorUtility.SetDirty(clip);
                string ctrlPath = $"{Dir}/User.controller";
                AnimatorController.CreateAnimatorControllerAtPathWithClip(ctrlPath, clip);
                var go = new GameObject("SheetUser");
                go.AddComponent<SpriteRenderer>().sprite = sprite;
                go.AddComponent<Animator>().runtimeAnimatorController = AssetDatabase.LoadAssetAtPath<RuntimeAnimatorController>(ctrlPath);
                st.userClip = clipPath; st.userSprite = sprite.name; st.userController = ctrlPath;
            }
            if (plan.scenes.Count > 0)
            {
                string id = plan.scenes[0], prefabPath = $"{plan.outDir}/{id}/{id}.prefab";
                var inst = (GameObject)PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>(prefabPath), scene);
                new GameObject("UserMarker").transform.SetParent(inst.transform, false);
                st.userPrefab = prefabPath;
            }
            Assert.IsTrue(EditorSceneManager.SaveScene(scene, ScenePath), "save the regression scene");
            AssetDatabase.SaveAssets();
            st.references = ScanReferences(plan, st.missing);
            File.WriteAllText(Path.Combine(d, "state.json"), JsonUtility.ToJson(st, true));
            Debug.Log($"[PXA-REGRESS] baseline: {st.sprites.Count} sprites, {st.guids.Count} generated assets, {st.references} references ({st.missing.Count} unresolved)");
        }

        [Test]
        public void Verify()
        {
            string d = StateDir();
            var plan = LoadPlan(d);
            string sf = Path.Combine(d, "state.json");
            if (!File.Exists(sf)) Assert.Ignore("no baseline: run the Baseline pass first");
            var before = JsonUtility.FromJson<State>(File.ReadAllText(sf));
            var now = new State();
            Record(now, plan);
            var problems = new List<string>();

            // 1. identities: every sprite still there keeps its fileID; every generated asset keeps its GUID
            int sameSprites = 0, goneSprites = 0;
            foreach (var e in before.sprites)
            {
                var v = Get(now.sprites, e.key);
                if (v == null) { goneSprites++; continue; }
                if (v != e.value) problems.Add($"sprite {e.key}: {e.value} → {v}"); else sameSprites++;
            }
            foreach (var e in before.guids)
            {
                var v = Get(now.guids, e.key);
                if (v == null) problems.Add($"{e.key} is gone");
                else if (v != e.value) problems.Add($"{e.key}: GUID {e.value} → {v}");
            }
            // 2. the changed assets changed, and the importer applied the new manifests
            var changed = plan.sheets.Select(id => $"{plan.outDir}/{id}/{id}.png")
                .Concat(plan.scenes.SelectMany(id => Pngs($"{plan.outDir}/{id}", id, true))).ToList();
            int appliedChanged = 0;
            foreach (var png in changed)
            {
                if (Get(now.files, png) == Get(before.files, png)) continue;   // a scene texture the change did not touch
                appliedChanged++;
                var key = Get(now.keys, png);
                if (string.IsNullOrEmpty(key) || key == Get(before.keys, png)) problems.Add($"{png} changed on disk but its new manifest was not applied (importer key {key})");
            }
            foreach (var id in plan.sheets.Concat(plan.scenes))
                if (Get(now.files, $"{plan.outDir}/{id}/{id}.pxa.json") == Get(before.files, $"{plan.outDir}/{id}/{id}.pxa.json")) problems.Add($"{id}: the manifest did not change (did pxa build run?)");
            if (appliedChanged == 0) problems.Add("no texture of the changed assets changed");
            // 3. references from scenes, prefabs, controllers and clips: nothing that resolved before is broken now
            int refs = ScanReferences(plan, now.missing);
            foreach (var m in now.missing.Except(before.missing)) problems.Add($"broken reference: {m}");
            if (refs < before.references) problems.Add($"{before.references - refs} reference(s) into the outputs disappeared");
            // 4. user additions
            if (before.userClip != null)
            {
                var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(before.userClip);
                if (AnimationUtility.GetObjectReferenceCurve(clip, EditorCurveBinding.PPtrCurve("UserChild", typeof(SpriteRenderer), "m_Sprite")) == null) problems.Add("user sprite curve lost");
                if (AnimationUtility.GetEditorCurve(clip, EditorCurveBinding.FloatCurve("UserChild", typeof(Transform), "m_LocalPosition.z")) == null) problems.Add("user float curve lost");
                if (AnimationUtility.GetObjectReferenceCurve(clip, EditorCurveBinding.PPtrCurve("", typeof(SpriteRenderer), "m_Sprite")) == null) problems.Add("the PXA sprite curve is gone");
            }
            var scene = EditorSceneManager.OpenScene(ScenePath, OpenSceneMode.Single);
            var roots = scene.GetRootGameObjects();
            if (before.userSprite != null)
            {
                var go = roots.FirstOrDefault(g => g.name == "SheetUser");
                var sr = go != null ? go.GetComponent<SpriteRenderer>() : null;
                if (sr == null || sr.sprite == null || sr.sprite.name != before.userSprite) problems.Add($"scene SpriteRenderer lost its sprite {before.userSprite} (now {(sr != null && sr.sprite != null ? sr.sprite.name : "none")})");
                var ac = go != null ? go.GetComponent<Animator>().runtimeAnimatorController as AnimatorController : null;
                var motion = ac != null ? ac.layers[0].stateMachine.defaultState.motion : null;
                if (motion == null || AssetDatabase.GetAssetPath(motion) != before.userClip) problems.Add("the user controller no longer plays the PXA clip");
            }
            if (before.userPrefab != null)
            {
                var inst = roots.FirstOrDefault(g => PrefabUtility.GetPrefabAssetPathOfNearestInstanceRoot(g) == before.userPrefab);
                if (inst == null) problems.Add($"the instance of {before.userPrefab} is gone from the scene");
                else
                {
                    if (PrefabUtility.GetPrefabInstanceStatus(inst) != PrefabInstanceStatus.Connected) problems.Add("the scene prefab instance is not connected");
                    if (inst.transform.Find("UserMarker") == null) problems.Add("the child added to the prefab instance is gone");
                    if (inst.GetComponentsInChildren<SpriteRenderer>(true).Any(r => r.sprite == null)) problems.Add("a renderer of the prefab instance has no sprite");
                }
            }
            Debug.Log($"[PXA-REGRESS] verify: {sameSprites} sprites kept their fileID ({goneSprites} gone), {before.guids.Count} generated assets kept their GUID, {appliedChanged} changed textures applied, {refs} references ({now.missing.Count} unresolved, {before.missing.Count} before)");
            Assert.IsEmpty(problems, string.Join("\n", problems));
        }
    }
}
