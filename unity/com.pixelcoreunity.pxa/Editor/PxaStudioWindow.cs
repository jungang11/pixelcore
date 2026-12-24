using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// The one window of the pipeline (PXA &gt; Studio): set the project up, see every generated asset and its state, build,
    /// build at every save, and write a request that any AI agent can work from. Everything it does is a pxa command, so
    /// an agent in a terminal and a person in this window do the same things.
    /// </summary>
    public sealed class PxaStudioWindow : EditorWindow
    {
        public const string DefaultWorkspace = "ArtSource/pxa", DefaultOut = "Art/PXA";
        const string WatchPref = "PXA.Studio.Watch", FilterPref = "PXA.Studio.Filter";
        static readonly string[] Types = { "all", "character", "vfx", "object", "prop", "scene" };
        static string[] Quality => new[] { L("약 64–70 px, 손으로 놓은 도트 (hd)", "about 64–70 px, hand-placed (hd)"), "48–56 px (hi)", "28–32 px (lo)" };
        static readonly string[] QualityStyle = { "adventure_hd", "seaside", "farm" };

        [Serializable] public sealed class Asset { public string id, type, style, state, notes, error; public string[] animations = Array.Empty<string>(); }
        [Serializable] sealed class Status { public bool ok; public string engine, error, hint; public string[] styles = Array.Empty<string>(); public Asset[] assets = Array.Empty<Asset>(); }

        /// <summary>The window speaks Korean on a Korean system, English elsewhere.</summary>
        static string L(string ko, string en) => Application.systemLanguage == SystemLanguage.Korean ? ko : en;

        Status m_Status;
        string m_Message = "", m_Wish = "";
        int m_Type, m_WishType = 1, m_WishQuality;
        Vector2 m_Scroll;
        PxaCliRun m_Run;
        string m_RunWhat;
        Action<PxaCliRun> m_Done;
        readonly Queue<(string what, string[] args, Action<PxaCliRun> done)> m_Queue = new Queue<(string, string[], Action<PxaCliRun>)>();
        FileSystemWatcher m_Watcher;
        double m_BuildAt;
        volatile bool m_Saved;
        bool m_Watch;
        readonly Dictionary<string, Sprite> m_Thumbs = new Dictionary<string, Sprite>();

        [MenuItem("PXA/Studio", false, 0)]
        public static void Open() => GetWindow<PxaStudioWindow>("PXA Studio").minSize = new Vector2(420, 360);

        static string ProjectRoot => Path.GetDirectoryName(Application.dataPath)?.Replace('\\', '/');

        /// <summary>The project's pxa workspace (absolute): the first pxa.project.json below the project, outside Assets and Library.</summary>
        public static string FindWorkspace(string root)
        {
            var usual = Path.Combine(root, DefaultWorkspace);
            if (File.Exists(Path.Combine(usual, "pxa.project.json"))) return usual.Replace('\\', '/');
            foreach (var d in Directory.GetDirectories(root))
            {
                if ("Assets Library Temp Logs obj Packages ProjectSettings UserSettings".Split(' ').Contains(Path.GetFileName(d)) || Path.GetFileName(d).StartsWith(".")) continue;
                foreach (var p in new[] { d }.Concat(Directory.GetDirectories(d))) if (File.Exists(Path.Combine(p, "pxa.project.json"))) return p.Replace('\\', '/');
            }
            return null;
        }

        void OnEnable()
        {
            m_Type = EditorPrefs.GetInt(FilterPref, 0);
            m_Watch = SessionState.GetBool(WatchPref, true);
            EditorApplication.update += Tick;
            SetWatcher();
            Refresh();
        }

        void OnDisable()
        {
            EditorApplication.update -= Tick;
            m_Watcher?.Dispose();
            m_Watcher = null;
            m_Run?.Kill();
        }

        // ---- commands -------------------------------------------------------------------------------------------------

        void Do(string what, Action<PxaCliRun> done, params string[] args)
        {
            if (m_Queue.Any(q => q.args.SequenceEqual(args))) return;
            m_Queue.Enqueue((what, args, done));
        }

        void Tick()
        {
            if (m_Saved) { m_Saved = false; m_BuildAt = EditorApplication.timeSinceStartup + 0.5; }
            if (m_Run != null)
            {
                if (!m_Run.Poll()) return;
                var r = m_Run; m_Run = null;
                m_Done?.Invoke(r);
                Repaint();
            }
            if (m_BuildAt > 0 && EditorApplication.timeSinceStartup >= m_BuildAt && !EditorApplication.isPlayingOrWillChangePlaymode)
            {
                m_BuildAt = 0;
                Do(L("상태 확인", "Checking"), r => { Read(r); BuildChanged(); }, "status", "--json");
            }
            if (m_Queue.Count == 0) return;
            var ws = FindWorkspace(ProjectRoot);
            var (what, args, done) = m_Queue.Dequeue();
            m_Run = new PxaCliRun();
            m_RunWhat = what; m_Done = done;
            if (!m_Run.Start(ws ?? ProjectRoot, args, out var error)) { m_Run = null; m_Message = error; m_Queue.Clear(); }
            Repaint();
        }

        void Refresh()
        {
            if (FindWorkspace(ProjectRoot) == null) { m_Status = null; Repaint(); return; }
            Do(L("상태 확인", "Checking"), Read, "status", "--json");
        }

        void Read(PxaCliRun r)
        {
            try { m_Status = JsonUtility.FromJson<Status>(r.Stdout); } catch (Exception) { m_Status = null; }
            m_Message = m_Status == null || r.ExitCode != 0 ? First(m_Status?.error, r.Stderr, L("pxa가 응답하지 않았습니다. Node 22 이상이 있는지 확인하세요.", "pxa did not answer. Is Node 22 or newer installed?")) : "";
            m_Thumbs.Clear();
        }

        static string First(params string[] s) => s.FirstOrDefault(x => !string.IsNullOrWhiteSpace(x))?.Trim() ?? "";

        static bool Light(Asset a) => a.type == "character" || a.type == "vfx" || a.type == "object";     // drawn on the CPU in seconds
        void BuildChanged()
        {
            var ids = m_Status?.assets.Where(a => a.state != "up to date" && a.state != "broken" && Light(a)).Select(a => a.id).ToArray();
            if (ids != null && ids.Length > 0) Build(ids);
        }

        void Build(params string[] ids) => Do(L("빌드", "Building") + $" {string.Join(", ", ids.Take(4))}{(ids.Length > 4 ? " …" : "")}", r =>
        {
            var lines = r.Stdout.Split('\n').Where(l => l.StartsWith("FAIL") || l.TrimStart().StartsWith("gate ") || l.TrimStart().StartsWith("→")).Select(l => l.Trim()).ToArray();
            m_Message = r.ExitCode == 0 ? "" : First(string.Join("\n", lines.Take(6)), r.Stderr);
            if (r.ExitCode != 0) Debug.LogWarning("[PXA] " + First(r.Stdout, r.Stderr));
            AssetDatabase.Refresh();
            Refresh();
        }, new[] { "build" }.Concat(ids).ToArray());

        void SetWatcher()
        {
            m_Watcher?.Dispose();
            m_Watcher = null;
            var ws = FindWorkspace(ProjectRoot);
            if (!m_Watch || ws == null) return;
            m_Watcher = new FileSystemWatcher(ws) { IncludeSubdirectories = true, NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.FileName | NotifyFilters.DirectoryName };
            void On(object s, FileSystemEventArgs e)
            {
                var p = e.FullPath.Replace('\\', '/').Substring(ws.Length).TrimStart('/');
                if ((p.StartsWith("assets/") || p.StartsWith("styles/")) && !Path.GetFileName(p).StartsWith(".") && !p.EndsWith(".tmp")) m_Saved = true;
            }
            m_Watcher.Changed += On; m_Watcher.Created += On; m_Watcher.Renamed += On;
            m_Watcher.EnableRaisingEvents = true;
        }

        // ---- window ---------------------------------------------------------------------------------------------------

        void OnGUI()
        {
            var ws = FindWorkspace(ProjectRoot);
            if (ws == null) { SetupGUI(); return; }
            using (new EditorGUILayout.HorizontalScope(EditorStyles.toolbar))
            {
                EditorGUI.BeginChangeCheck();
                m_Type = GUILayout.Toolbar(m_Type, Types, EditorStyles.toolbarButton, GUILayout.Width(350));
                if (EditorGUI.EndChangeCheck()) EditorPrefs.SetInt(FilterPref, m_Type);
                GUILayout.FlexibleSpace();
                EditorGUI.BeginChangeCheck();
                m_Watch = GUILayout.Toggle(m_Watch, new GUIContent(L("저장하면 빌드", "Build on save"), L("스펙이 저장되면 캐릭터와 이펙트를 바로 다시 만듭니다. 배경과 소품은 직접 누르세요 (GPU, 십수 초 이상).", "Characters and effects are built again as soon as their spec is saved. Build scenes and props yourself (GPU, 10 seconds and more).")), EditorStyles.toolbarButton);
                if (EditorGUI.EndChangeCheck()) { SessionState.SetBool(WatchPref, m_Watch); SetWatcher(); }
                using (new EditorGUI.DisabledScope(m_Run != null))
                {
                    if (GUILayout.Button(L("바뀐 것 빌드", "Build changed"), EditorStyles.toolbarButton) && m_Status != null)
                    {
                        var ids = m_Status.assets.Where(a => a.state != "up to date" && a.state != "broken").Select(a => a.id).ToArray();
                        if (ids.Length > 0) Build(ids); else ShowNotification(new GUIContent(L("모두 최신입니다", "Everything is up to date")));
                    }
                    if (GUILayout.Button(L("새로 고침", "Refresh"), EditorStyles.toolbarButton)) Refresh();
                }
            }
            if (m_Run != null) EditorGUILayout.LabelField($"{m_RunWhat} … {(DateTime.Now - m_Run.Started).TotalSeconds:0} s", EditorStyles.miniLabel);
            if (!string.IsNullOrEmpty(m_Message)) EditorGUILayout.HelpBox(m_Message, MessageType.Warning);
            m_Scroll = EditorGUILayout.BeginScrollView(m_Scroll);
            foreach (var a in m_Status?.assets ?? Array.Empty<Asset>()) if (m_Type == 0 || a.type == Types[m_Type]) Row(ws, a);
            EditorGUILayout.EndScrollView();
            RequestGUI(ws);
        }

        void OnInspectorUpdate() { if (m_Run != null) Repaint(); }

        void Row(string ws, Asset a)
        {
            using (new EditorGUILayout.HorizontalScope(EditorStyles.helpBox))
            {
                var r = GUILayoutUtility.GetRect(48, 48, GUILayout.Width(48));
                var s = Thumb(a);
                if (s != null)
                {
                    var t = s.rect; float k = Mathf.Min(48 / t.width, 48 / t.height);
                    GUI.DrawTextureWithTexCoords(new Rect(r.center.x - t.width * k / 2, r.yMax - t.height * k, t.width * k, t.height * k), s.texture,
                        new Rect(t.x / s.texture.width, t.y / s.texture.height, t.width / s.texture.width, t.height / s.texture.height));
                }
                using (new EditorGUILayout.VerticalScope())
                {
                    using (new EditorGUILayout.HorizontalScope())
                    {
                        EditorGUILayout.LabelField(a.id, EditorStyles.boldLabel, GUILayout.MinWidth(80));
                        GUILayout.FlexibleSpace();
                        var c = GUI.color;
                        GUI.color = a.state == "up to date" ? c : a.state == "failed" || a.state == "broken" ? new Color(1, 0.55f, 0.45f) : new Color(1, 0.85f, 0.45f);
                        GUILayout.Label(State(a.state), EditorStyles.miniLabel);
                        GUI.color = c;
                    }
                    EditorGUILayout.LabelField(string.IsNullOrEmpty(a.error) ? string.Join(" · ", a.animations ?? Array.Empty<string>()) : a.error, EditorStyles.miniLabel);
                    using (new EditorGUILayout.HorizontalScope())
                    {
                        using (new EditorGUI.DisabledScope(m_Run != null)) if (GUILayout.Button(L("빌드", "Build"), EditorStyles.miniButtonLeft, GUILayout.Width(48))) Build(a.id);
                        if (GUILayout.Button(L("스펙", "Spec"), EditorStyles.miniButtonMid, GUILayout.Width(48))) EditorUtility.OpenWithDefaultApp($"{ws}/assets/{a.id}/asset.json");
                        if (GUILayout.Button(L("찾기", "Find"), EditorStyles.miniButtonMid, GUILayout.Width(48))) Ping(a);
                        if (GUILayout.Button(L("수정 의뢰 복사", "Copy change request"), EditorStyles.miniButtonRight, GUILayout.Width(100))) Copy(ChangeRequest(a, m_Wish));
                    }
                }
            }
        }

        static string State(string s) => s switch { "up to date" => L("최신", "up to date"), "changed" => L("바뀜", "changed"), "not built" => L("아직 안 만듦", "not built"), "failed" => L("실패", "failed"), _ => L("스펙 오류", "spec error") };

        static string AssetPathOf(Asset a) => AssetDatabase.FindAssets($"{a.id} t:{(a.type == "scene" ? "Prefab" : "Texture2D")}").Select(AssetDatabase.GUIDToAssetPath)
            .FirstOrDefault(p => Path.GetFileNameWithoutExtension(p) == a.id && File.Exists(Path.ChangeExtension(p, null) + PxaManifest.Suffix));

        static void Ping(Asset a)
        {
            var p = AssetPathOf(a);
            if (p == null) return;
            var o = AssetDatabase.LoadMainAssetAtPath(p);
            Selection.activeObject = o;
            EditorGUIUtility.PingObject(o);
        }

        Sprite Thumb(Asset a)
        {
            if (m_Thumbs.TryGetValue(a.id, out var s)) return s;
            var p = a.type == "scene" ? null : AssetPathOf(a);
            if (p != null)
            {
                var all = AssetDatabase.LoadAllAssetsAtPath(p).OfType<Sprite>().ToArray();
                s = all.FirstOrDefault(x => x.name.EndsWith("__idle__side__0") || x.name.EndsWith("__idle__0")) ?? all.FirstOrDefault(x => x.name.EndsWith("__1")) ?? all.FirstOrDefault();
            }
            return m_Thumbs[a.id] = s;
        }

        // ---- request for an AI agent --------------------------------------------------------------------------------------

        void RequestGUI(string ws)
        {
            EditorGUILayout.LabelField(L("AI에게 의뢰", "Ask an AI agent"), EditorStyles.boldLabel);
            m_Wish = EditorGUILayout.TextArea(m_Wish, GUILayout.MinHeight(44));
            using (new EditorGUILayout.HorizontalScope())
            {
                m_WishType = EditorGUILayout.Popup(m_WishType, new[] { L("종류는 알아서", "any kind"), L("캐릭터", "character"), L("이펙트", "effect"), L("물건", "object"), L("소품 (GPU)", "prop (GPU)"), L("배경", "scene") }, GUILayout.Width(110));
                using (new EditorGUI.DisabledScope(m_WishType != 1)) m_WishQuality = EditorGUILayout.Popup(m_WishQuality, Quality);
                if (GUILayout.Button(new GUIContent(L("AI 지침 갱신", "Update guide"), "AGENTS.md"), GUILayout.Width(100))) Do(L("AI 지침 쓰기", "Writing the guide for AI agents"), Check, "agents");
                using (new EditorGUI.DisabledScope(string.IsNullOrWhiteSpace(m_Wish))) if (GUILayout.Button(L("의뢰 복사", "Copy request"), GUILayout.Width(80))) Copy(NewRequest(m_Wish, Types[m_WishType], QualityStyle[m_WishQuality], m_Status?.assets ?? Array.Empty<Asset>()));
            }
        }

        void Copy(string text)
        {
            EditorGUIUtility.systemCopyBuffer = text;
            ShowNotification(new GUIContent(L("복사했습니다. 쓰는 AI에게 붙여 넣으세요.", "Copied. Paste it to your AI agent.")));
        }

        /// <summary>A request for a new asset, complete enough for an agent that sees this project for the first time.</summary>
        public static string NewRequest(string wish, string type, string style, IReadOnlyCollection<Asset> have)
        {
            var peers = have.Where(a => (type == "all" || a.type == type) && (type != "character" || a.style == style)).Select(a => a.id).Take(12).ToArray();
            return $"{wish.Trim()}\n\n---\n" + Guide
                + (type == "all" ? "" : L("- 종류: ", "- Kind: ") + type + "\n") + (type == "character" ? L("- 스타일: ", "- Style: ") + style + "\n" : "")
                + (peers.Length > 0 ? L("- 나란히 놓일 에셋: ", "- It stands beside: ") + string.Join(", ", peers) + L(" (크기, 빛, 색을 맞추고 pxa look으로 비교하세요)\n", " (match size, light and colours; compare with pxa look)\n") : "")
                + L("- 끝나면: 새 id, 애니메이션 표, 빌드 결과, 아직 마음에 들지 않는 점을 알려 주세요.\n", "- When done, tell me: the new id, a table of its animations, the build result, what you are not happy with yet.\n");
        }

        /// <summary>A request to change an asset that is there.</summary>
        public static string ChangeRequest(Asset a, string wish) =>
            L($"\"{a.id}\"({a.type})를 고쳐 주세요: ", $"Change \"{a.id}\" ({a.type}): ") + (string.IsNullOrWhiteSpace(wish) ? L("<바꿀 점>", "<what to change>") : wish.Trim()) + "\n\n---\n" + Guide
            + L($"- 스펙: assets/{a.id}/asset.json (작업 폴더 안), 스타일 {a.style}\n", $"- Spec: assets/{a.id}/asset.json (in the workspace), style {a.style}\n")
            + L("- 지금 있는 애니메이션: ", "- Its animations: ") + string.Join(", ", a.animations ?? Array.Empty<string>()) + L(". 이름과 뷰는 게임이 참조하므로 바꾸지 마세요.\n", ". The game refers to their names and views: keep them.\n")
            + L("- 고친 뒤 pxa look으로 모든 프레임을 직접 보고, 전후를 비교해 알려 주세요.\n", "- Look at every frame with pxa look afterwards and compare before and after.\n");

        static string Guide => L("이 Unity 프로젝트의 도트는 pxa로 만듭니다. 먼저 프로젝트 루트의 AGENTS.md에서 \"Pixel art in this project (pxa)\"를 읽고 그 순서를 따르세요.\n",
            "The pixel art of this Unity project is made with pxa. First read \"Pixel art in this project (pxa)\" in AGENTS.md at the project root and follow it.\n");

        // ---- first use -----------------------------------------------------------------------------------------------------

        void SetupGUI()
        {
            EditorGUILayout.LabelField(L("이 프로젝트에는 아직 도트 작업 폴더가 없습니다.", "This project has no pixel-art workspace yet."), EditorStyles.wordWrappedLabel);
            EditorGUILayout.HelpBox(L($"시작하면 {DefaultWorkspace} 폴더(스펙, 스타일, 고정된 엔진)와 AI 에이전트용 지침(AGENTS.md)을 만듭니다. 이미 있는 파일은 덮어쓰지 않습니다.\n필요한 것: Node 22 이상. 배경과 소품에는 Chrome이나 Edge도 필요합니다.",
                $"This makes {DefaultWorkspace} (specs, styles, a pinned engine) and a guide for AI agents (AGENTS.md). Files that exist are kept.\nNeeded: Node 22 or newer; Chrome or Edge as well for scenes and props."), MessageType.Info);
            using (new EditorGUI.DisabledScope(m_Run != null || m_Queue.Count > 0))
                if (GUILayout.Button(L("시작하기", "Set up"), GUILayout.Height(28)))
                {
                    Do(L("작업 폴더 만들기", "Making the workspace"), Check, "init", DefaultWorkspace, "--unity", DefaultOut);
                    Do(L("AI 지침 쓰기", "Writing the guide for AI agents"), r => { Check(r); SetWatcher(); Refresh(); }, "agents");
                }
            if (m_Run != null) EditorGUILayout.LabelField($"{m_RunWhat} …", EditorStyles.miniLabel);
            if (!string.IsNullOrEmpty(m_Message)) EditorGUILayout.HelpBox(m_Message, MessageType.Error);
        }

        void Check(PxaCliRun r) { m_Message = r.ExitCode == 0 ? "" : First(r.Stderr, r.Stdout); if (r.ExitCode != 0) m_Queue.Clear(); }
    }
}
