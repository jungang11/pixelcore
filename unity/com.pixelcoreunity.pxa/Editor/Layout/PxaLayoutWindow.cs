using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// PXA &gt; Scene Layout Editor (F20, D-32): move and resize the items of a PXA scene's plan.json (the boxes the
    /// scene's page reads: a lamp post, the mill, the wheel, …) with Scene-view handles or numbers, in whole scene px,
    /// then Apply: write the changed numbers back to plan.json in the pxa workspace and run <c>pxa build &lt;scene&gt;</c>
    /// in the background; the outputs are reimported, so lights, shadows and glow come from the new bake. Items the page
    /// does not read from the plan are shown read-only (they are edited in the scene script).
    /// </summary>
    public sealed class PxaLayoutWindow : EditorWindow
    {
        PxaLayoutTarget m_Target;
        string m_LoadError;
        [SerializeField] PxaLayoutSession m_Session;   // HideAndDontSave: survives domain reloads with the window
        PxaCliRun m_Run;
        bool m_ReloadLocked, m_Cancelled;
        [SerializeField] string m_RunPlanBefore;        // plan.json before the running Apply (to restore after a failed build)
        string m_Result = "";
        MessageType m_ResultType = MessageType.None;
        readonly List<string> m_ResultLines = new List<string>();
        string m_Log = "";
        bool m_ShowSettings, m_ShowLog;
        Vector2 m_Scroll, m_LogScroll;
        [SerializeField] Transform m_RootRef;
        [SerializeField] string m_LoadedText;   // the plan text the edits apply to (kept over a domain reload)
        // plan.json as it was before this window's first Apply, and what the window wrote last: a value moved back to
        // the baseline's pixel gets the baseline's text again (moving back gives the original file across Applies)
        [SerializeField] string m_BaselinePath, m_BaselineText, m_LastWritten;

        static readonly Color EditColor = new Color(0.2f, 0.85f, 1f, 1), SelColor = new Color(1f, 0.85f, 0.1f, 1), ReadColor = new Color(0.7f, 0.7f, 0.7f, 0.6f);

        [MenuItem("PXA/Scene Layout Editor", false, 40)]
        public static PxaLayoutWindow Open()
        {
            var w = GetWindow<PxaLayoutWindow>();
            w.titleContent = new GUIContent("PXA Scene Layout");
            if (w.m_Target == null || w.m_Target.Root == null) w.TryLoad(Selection.activeGameObject);
            return w;
        }

        // ---- lifetime ------------------------------------------------------------------------------------------------

        void OnEnable()
        {
            if (m_Session == null) { m_Session = CreateInstance<PxaLayoutSession>(); m_Session.hideFlags = HideFlags.HideAndDontSave; }
            SceneView.duringSceneGui += OnSceneGUI;
            Undo.undoRedoPerformed += OnUndoRedo;
            EditorApplication.update += Tick;
            EditorApplication.playModeStateChanged += OnPlayMode;
            if (m_RootRef != null && m_Target == null) TryLoad(m_RootRef.gameObject, keepEdits: true);
            UpdateTitle();
        }

        void OnPlayMode(PlayModeStateChange s)
        {
            if (s != PlayModeStateChange.ExitingEditMode || m_Run == null) return;
            EditorApplication.isPlaying = false;   // the build would lose its window (domain reload) and race the reimport
            Debug.LogWarning("[PXA] Scene Layout: pxa build is running; enter Play mode when it has finished (or cancel it).");
        }

        void LockReload(bool on)
        {
            if (on == m_ReloadLocked) return;
            m_ReloadLocked = on;
            if (on) EditorApplication.LockReloadAssemblies(); else EditorApplication.UnlockReloadAssemblies();
        }

        void OnDisable()
        {
            SceneView.duringSceneGui -= OnSceneGUI;
            Undo.undoRedoPerformed -= OnUndoRedo;
            EditorApplication.update -= Tick;
            EditorApplication.playModeStateChanged -= OnPlayMode;
            LockReload(false);
        }

        void OnDestroy()
        {
            if (m_Run != null && m_Run.Running) Debug.LogWarning("[PXA] Scene Layout: the window closed while pxa build was running; it goes on in the background. Reimport when it ends.");
            LockReload(false);
            if (m_Session != null) { Undo.ClearUndo(m_Session); DestroyImmediate(m_Session); }
        }

        void OnUndoRedo() { UpdateTitle(); Repaint(); SceneView.RepaintAll(); }

        // ---- API (also for scripts and tests) -------------------------------------------------------------------------

        public PxaLayoutTarget Target => m_Target;
        public bool Busy => m_Run != null;
        public string LastResult => m_Result;
        public MessageType LastResultType => m_ResultType;
        /// <summary>The last build's command, exit code, stderr and stdout.</summary>
        public string LastLog => m_Log;
        /// <summary>The last result's detail lines (failed gates, the CLI's error and hint, warnings).</summary>
        public IReadOnlyList<string> LastResultLines => m_ResultLines;
        public int EditCount { get { int n = 0; foreach (var e in m_Session.edits) if (!e.IsEmpty) n++; return n; } }
        public bool Dirty => EditCount > 0;

        /// <summary>
        /// Loads the PXA scene <paramref name="go"/> belongs to; drops unsaved edits (kept with <paramref name="keepEdits"/>
        /// when plan.json is still the text they were made on, e.g. after a domain reload).
        /// </summary>
        public bool TryLoad(GameObject go, bool keepEdits = false)
        {
            m_Target = null;
            m_LoadError = null;
            var root = PxaLayoutTarget.FindRoot(go, out var manifest, out var why);
            if (root == null)
            {
                var all = PxaLayoutTarget.FindAll();
                if (all.Count == 1) root = PxaLayoutTarget.FindRoot(all[0].gameObject, out manifest, out why);
            }
            if (root == null) { m_LoadError = why; Repaint(); return false; }
            m_Target = PxaLayoutTarget.Load(root, manifest, out m_LoadError);
            m_RootRef = m_Target != null ? root : null;
            if (m_Target != null && (m_Target.PlanPath != m_BaselinePath || m_Target.Plan.Text != m_LastWritten))
            {
                // another file, or someone else wrote it since the window did: it is the new baseline
                m_BaselinePath = m_Target.PlanPath;
                m_BaselineText = m_Target.Plan.Text;
                m_LastWritten = null;
            }
            if (!(keepEdits && m_Target != null && m_Target.Plan.Text == m_LoadedText)) ClearEdits();
            m_LoadedText = m_Target?.Plan.Text;
            UpdateTitle();
            Repaint();
            SceneView.RepaintAll();
            return m_Target != null;
        }

        void ClearEdits()
        {
            if (m_Session == null) return;
            m_Session.edits.Clear();
            Undo.ClearUndo(m_Session);
        }

        PxaPlanDocument.Edit GetEdit(string id)
        {
            foreach (var e in m_Session.edits) if (e.Id == id) return e;
            return new PxaPlanDocument.Edit { Id = id };
        }

        void SetEdit(PxaPlanDocument.Edit e)
        {
            for (int i = 0; i < m_Session.edits.Count; i++)
                if (m_Session.edits[i].Id == e.Id) { m_Session.edits[i] = e; return; }
            m_Session.edits.Add(e);
        }

        /// <summary>Moves <paramref name="id"/> and its group by whole scene px (undoable).</summary>
        public void Move(string id, int dx, int dy)
        {
            if (m_Target == null || m_Run != null || (dx == 0 && dy == 0) || !m_Target.Editable.Contains(id)) return;
            Undo.RecordObject(m_Session, "PXA Layout Move");
            foreach (var g in m_Target.GroupOf(id))
            {
                var e = GetEdit(g);
                e.Dx += dx; e.Dy += dy;
                SetEdit(e);
            }
            Changed();
        }

        /// <summary>New size of a box (or an outline's bounds) in px; 0 keeps a side (undoable).</summary>
        public void Resize(string id, int w, int h)
        {
            if (m_Target == null || m_Run != null || !m_Target.Editable.Contains(id)) return;
            var it = m_Target.Plan.Find(id);
            if (it == null || it.Kind == PxaPlanDocument.ItemKind.Point) return;
            var b = it.PxBox(m_Target.Plan.Width, m_Target.Plan.Height);
            Undo.RecordObject(m_Session, "PXA Layout Resize");
            var e = GetEdit(id);
            e.W = w > 0 && w != b.width ? Math.Max(1, w) : 0;
            e.H = h > 0 && h != b.height ? Math.Max(1, h) : 0;
            SetEdit(e);
            Changed();
        }

        /// <summary>An item's place now (file + unsaved edit), scene px.</summary>
        public PxRect Current(string id) => Current(m_Target, m_Target.Plan.Find(id));

        PxRect Current(PxaLayoutTarget t, PxaPlanDocument.Item it)
        {
            var b = it.PxBox(t.Plan.Width, t.Plan.Height);
            var id = it.Id;
            var e = GetEdit(id);
            return new PxRect(b.x + e.Dx, b.y + e.Dy, e.W > 0 ? e.W : b.width, e.H > 0 ? e.H : b.height);
        }

        /// <summary>Selects an item (its handles show in the Scene view); "" = none.</summary>
        public void Select(string id)
        {
            m_Session.selected = id ?? "";
            Repaint();
            SceneView.RepaintAll();
        }

        public void Revert()
        {
            if (m_Session.edits.Count == 0 || m_Run != null) return;
            Undo.RecordObject(m_Session, "PXA Layout Revert");
            m_Session.edits.Clear();
            Changed();
        }

        void UpdateTitle() => titleContent = new GUIContent(m_Session != null && Dirty ? "PXA Scene Layout*" : "PXA Scene Layout");

        void Changed()
        {
            UpdateTitle();
            Repaint();
            SceneView.RepaintAll();
        }

        /// <summary>
        /// Writes the edits to plan.json (refused when the file changed on disk since it was loaded) and starts
        /// <c>pxa build &lt;scene&gt; --json</c> in the workspace. The result arrives in <see cref="LastResult"/>.
        /// </summary>
        public bool Apply(out string error)
        {
            error = null;
            if (m_Target == null) { error = "No scene loaded."; return false; }
            if (m_Run != null) { error = "A build is running."; return false; }
            if (EditorApplication.isPlayingOrWillChangePlaymode) { error = "Exit Play mode first."; return false; }
            if (m_Target.PlanChangedOnDisk())
            {
                error = $"{PxaLayoutTarget.Display(m_Target.PlanPath)} changed on disk since it was loaded. Nothing was written: Reload (your unsaved edits are dropped) and edit again.";
                return false;
            }
            string before = m_Target.Plan.Text, text;
            try
            {
                PxaPlanDocument baseline = null;
                if (m_BaselineText != null && m_BaselinePath == m_Target.PlanPath && m_BaselineText != before)
                    {
                    try { baseline = PxaPlanDocument.Parse(m_BaselineText); baseline.UseSize(m_Target.Plan.Width, m_Target.Plan.Height); }
                    catch (FormatException) { }
                }
                text = m_Target.Plan.Write(m_Session.edits, baseline);
            }
            catch (Exception e) { error = e.Message; return false; }
            if (text == before) return StartBuild(out error);
            try { WritePreservingBom(m_Target.PlanPath, text); m_LastWritten = text; }
            catch (Exception e) { error = $"Could not write plan.json: {e.Message}"; return false; }
            m_RunPlanBefore = before;   // the restore point, until a build succeeds
            if (StartBuild(out error)) return true;
            TryLoad(m_Target.Root.gameObject);   // plan.json holds the edits now: show it as it is
            error = "plan.json is saved, but " + error;
            return false;
        }

        /// <summary>Stops the running build (the whole process tree); its result arrives as a failed build.</summary>
        public void CancelBuild() { if (m_Run == null) return; m_Cancelled = true; m_Run.Kill(); }

        /// <summary>Runs <c>pxa build &lt;scene&gt;</c> without changing plan.json (e.g. after a failed build).</summary>
        public bool Rebuild(out string error)
        {
            error = null;
            if (m_Run != null) { error = "A build is running."; return false; }
            if (EditorApplication.isPlayingOrWillChangePlaymode) { error = "Exit Play mode first."; return false; }
            return StartBuild(out error);
        }

        bool StartBuild(out string error)
        {
            error = null;
            if (m_Target == null) { error = "No scene loaded."; return false; }
            var run = new PxaCliRun();
            if (!run.Start(m_Target.WorkspaceDir, new[] { "build", m_Target.AssetId, "--json" }, out error))
            {
                SetResult($"pxa build did not start: {error}", MessageType.Error);
                return false;
            }
            m_Run = run;
            LockReload(true);
            m_ResultLines.Clear();
            SetResult($"Building {m_Target.AssetId}…", MessageType.Info);
            return true;
        }

        static void WritePreservingBom(string path, string text)
        {
            var old = File.Exists(path) ? File.ReadAllBytes(path) : Array.Empty<byte>();
            bool bom = old.Length >= 3 && old[0] == 0xEF && old[1] == 0xBB && old[2] == 0xBF;
            var tmp = path + ".pxa-layout.tmp";
            File.WriteAllText(tmp, text, new UTF8Encoding(bom));
            if (File.Exists(path)) File.Replace(tmp, path, null); else File.Move(tmp, path);
        }

        void Tick()
        {
            if (m_Run == null) return;
            if (!m_Run.Poll()) { if ((DateTime.Now - m_Run.Started).TotalSeconds % 1 < 0.1) Repaint(); return; }
            var run = m_Run;
            m_Run = null;
            LockReload(false);
            Finish(run);
        }

        void Finish(PxaCliRun run)
        {
            m_Log = $"> {run.Command}\n(exit {run.ExitCode}, {(DateTime.Now - run.Started).TotalSeconds:0} s)\n\n{run.Stderr}\n{run.Stdout}";
            m_ResultLines.Clear();
            string status = null;
            try
            {
                if (PxaJson.Parse(run.Stdout) is Dictionary<string, object> o && o.TryGetValue("results", out var rs) && rs is List<object> list && list.Count > 0
                    && list[0] is Dictionary<string, object> r0)
                {
                    status = r0.TryGetValue("status", out var st) ? st as string : null;
                    if (r0.TryGetValue("gates", out var gs) && gs is List<object> gates)
                        foreach (var g in gates)
                            if (g is Dictionary<string, object> gd && gd.TryGetValue("ok", out var ok) && ok is bool b && !b)
                            {
                                var rest = new Dictionary<string, object>(gd);
                                rest.Remove("ok");
                                m_ResultLines.Add("gate " + PxaJson.Compact(rest));
                            }
                    foreach (var key in new[] { "error", "message", "hint" })
                        if (r0.TryGetValue(key, out var msg) && msg is string ms && ms.Length > 0) m_ResultLines.Add(key == "hint" ? "hint: " + ms : ms);
                    if (r0.TryGetValue("warnings", out var ws) && ws is List<object> wl)
                        foreach (var w in wl) m_ResultLines.Add("warning: " + w);
                }
            }
            catch (Exception) { /* not JSON: the log has it */ }

            AssetDatabase.Refresh();
            bool cancelled = m_Cancelled;
            m_Cancelled = false;
            if (cancelled) { SetResult("Build cancelled. plan.json is saved; the outputs are as before unless the build had reached its write step. Restore the previous plan.json, or Rebuild.", MessageType.Warning); m_ResultLines.Clear(); }
            else switch (run.ExitCode)
            {
                case 0:
                    SetResult($"pxa build {m_Target?.AssetId}: {status ?? "ok"}. Reimported; plan.json saved.", MessageType.Info);
                    break;
                case 4:
                    SetResult("pxa refused to overwrite outputs that were edited by hand (exit 4): plan.json is saved, the scene's outputs are not. " +
                              "Restore or re-create the edited outputs (or build with --force in a terminal), then Rebuild.", MessageType.Error);
                    break;
                case 1:
                    SetResult($"pxa build {m_Target?.AssetId}: a gate or the render failed (exit 1). plan.json is saved; see the gates below. " +
                              "Restore the previous plan.json or change the layout and Apply again.", MessageType.Error);
                    break;
                default:
                    SetResult($"pxa build ended with exit {run.ExitCode} (2 = usage / schema, 3 = environment: Node, Chrome, GPU). See the log.", MessageType.Error);
                    break;
            }
            if (!cancelled && !string.IsNullOrEmpty(run.Stderr) && run.ExitCode != 0 && m_ResultLines.Count == 0)
                foreach (var l in run.Stderr.Split('\n')) if (l.Trim().Length > 0) m_ResultLines.Add(l.Trim());
            if (cancelled) Debug.Log("[PXA] Scene Layout: " + m_Result);
            else if (run.ExitCode != 0) Debug.LogWarning("[PXA] Scene Layout: " + m_Result + (m_ResultLines.Count > 0 ? "\n" + string.Join("\n", m_ResultLines) : ""));
            else Debug.Log("[PXA] Scene Layout: " + m_Result);

            // reload what is on disk now (the edits are in it)
            if (m_Target != null && m_Target.Root != null) TryLoad(m_Target.Root.gameObject);   // keeps the result
            if (run.ExitCode == 0 && !cancelled) m_RunPlanBefore = null;
            Repaint();
        }

        void SetResult(string text, MessageType type) { m_Result = text; m_ResultType = type; Repaint(); }

        /// <summary>After a failed build: put back the plan.json from before the Apply (nothing is rebuilt).</summary>
        public bool RestorePrevious(out string error)
        {
            error = null;
            if (m_Target == null || m_RunPlanBefore == null) { error = "Nothing to restore."; return false; }
            if (m_Target.PlanChangedOnDisk()) { error = "plan.json changed on disk since it was loaded; not restored."; return false; }
            WritePreservingBom(m_Target.PlanPath, m_RunPlanBefore);
            m_LastWritten = m_RunPlanBefore;
            m_RunPlanBefore = null;
            TryLoad(m_Target.Root.gameObject);
            SetResult("Previous plan.json restored (not built: Rebuild to bring the outputs back in line).", MessageType.Info);
            return true;
        }

        // ---- window --------------------------------------------------------------------------------------------------

        // What the window shows, fixed at each Layout event: a build ending (EditorApplication.update) or a script call
        // between Layout and Repaint must not change the controls drawn in between
        struct View
        {
            public PxaLayoutTarget Target;
            public bool Running, Playing, Restore, ShowLog, ShowSettings;
            public string Result, Log, LoadError;
        }
        View m_View;

        void OnGUI()
        {
            if (Event.current.type == EventType.Layout)
                m_View = new View
                {
                    Target = m_Target != null && m_Target.Root != null ? m_Target : null, Running = m_Run != null, Playing = EditorApplication.isPlaying,
                    Restore = m_RunPlanBefore != null, ShowLog = m_ShowLog, ShowSettings = m_ShowSettings, Result = m_Result, Log = m_Log, LoadError = m_LoadError,
                };
            var v = m_View;
            var t = v.Target;
            EditorGUILayout.Space(2);
            using (new EditorGUILayout.HorizontalScope())
            {
                EditorGUILayout.LabelField(t != null ? $"Scene: {t.AssetId}" : "No PXA scene", EditorStyles.boldLabel);
                if (GUILayout.Button("Use Selection", GUILayout.Width(100))) { TryLoad(Selection.activeGameObject); GUIUtility.ExitGUI(); }
            }
            if (t == null)
            {
                EditorGUILayout.HelpBox(v.LoadError ?? "Select a PXA scene (prefab instance) and press Use Selection.", MessageType.Info);
                Settings(v.ShowSettings);
                return;
            }
            EditorGUILayout.LabelField("Workspace", PxaLayoutTarget.Display(t.WorkspaceDir), EditorStyles.miniLabel);
            EditorGUILayout.LabelField("Plan", $"{PxaLayoutTarget.Display(t.PlanPath)}  ({t.Plan.Width}×{t.Plan.Height} px; movable: {t.EditableSource})", EditorStyles.miniLabel);
            foreach (var n in t.Notes) EditorGUILayout.HelpBox(n, MessageType.Warning);
            if (v.Playing) EditorGUILayout.HelpBox("Play mode: handles follow the bands; editing is off.", MessageType.Info);
            bool locked = v.Running || v.Playing || t != m_Target;

            m_Scroll = EditorGUILayout.BeginScrollView(m_Scroll);
            using (new EditorGUI.DisabledScope(locked))
                foreach (var it in t.Plan.Items) ItemRow(t, it, locked);
            EditorGUILayout.EndScrollView();

            EditorGUILayout.Space(4);
            int n0 = EditCount;
            EditorGUILayout.LabelField(n0 > 0 ? $"● {n0} unsaved change(s)" : "No unsaved changes", n0 > 0 ? EditorStyles.boldLabel : EditorStyles.label);
            using (new EditorGUILayout.HorizontalScope())
            using (new EditorGUI.DisabledScope(locked))
            {
                using (new EditorGUI.DisabledScope(n0 == 0))
                {
                    if (GUILayout.Button(new GUIContent("Apply", "Write plan.json and run pxa build (background)"), GUILayout.Height(24)))
                    {
                        if (!Apply(out var err)) SetResult(err, MessageType.Error);
                        GUIUtility.ExitGUI();
                    }
                    if (GUILayout.Button("Revert", GUILayout.Height(24))) Revert();
                }
                if (GUILayout.Button(new GUIContent("Reload", "Read plan.json again (drops unsaved edits)"), GUILayout.Height(24))) { TryLoad(t.Root.gameObject); GUIUtility.ExitGUI(); }
                if (GUILayout.Button(new GUIContent("Rebuild", "pxa build without changing plan.json"), GUILayout.Height(24)))
                {
                    if (!Rebuild(out var err)) SetResult(err, MessageType.Error);
                    GUIUtility.ExitGUI();
                }
            }

            if (v.Running)
            {
                var run = m_Run;
                var secs = run != null ? (DateTime.Now - run.Started).TotalSeconds : 0;
                EditorGUILayout.HelpBox($"pxa build {t.AssetId} running… {secs:0} s (a scene bake takes minutes)\n{run?.LastLine}", MessageType.Info);
                if (GUILayout.Button("Cancel build")) CancelBuild();
            }
            else if (!string.IsNullOrEmpty(v.Result))
            {
                EditorGUILayout.HelpBox(m_Result + (m_ResultLines.Count > 0 ? "\n" + string.Join("\n", m_ResultLines) : ""), m_ResultType);
                if (v.Restore && GUILayout.Button("Restore previous plan.json"))
                {
                    if (!RestorePrevious(out var err)) SetResult(err, MessageType.Error);
                    GUIUtility.ExitGUI();
                }
            }
            if (!string.IsNullOrEmpty(v.Log))
            {
                m_ShowLog = EditorGUILayout.Foldout(m_ShowLog, "Build log", true);
                if (v.ShowLog)
                {
                    m_LogScroll = EditorGUILayout.BeginScrollView(m_LogScroll, GUILayout.Height(160));
                    EditorGUILayout.TextArea(v.Log, EditorStyles.wordWrappedMiniLabel);
                    EditorGUILayout.EndScrollView();
                }
            }
            Settings(v.ShowSettings);
        }

        void ItemRow(PxaLayoutTarget t, PxaPlanDocument.Item it, bool locked)
        {
            bool editable = t.Editable.Contains(it.Id);
            bool sel = m_Session.selected == it.Id;
            using (new EditorGUILayout.HorizontalScope())
            {
                var e = GetEdit(it.Id);
                string label = (e.IsEmpty ? "" : "● ") + it.Id;
                if (GUILayout.Toggle(sel, new GUIContent(label, $"{it.Kind}, plane {it.Plane ?? "play"}"), EditorStyles.miniButtonLeft, GUILayout.Width(130)) != sel)
                {
                    m_Session.selected = sel ? "" : it.Id;
                    SceneView.RepaintAll();
                }
                var c = Current(t, it);
                if (!editable)
                {
                    EditorGUILayout.LabelField($"{c}  read-only: edit via the scene script (AI-assisted)", EditorStyles.miniLabel);
                    return;
                }
                EditorGUIUtility.labelWidth = 14;
                int x = EditorGUILayout.DelayedIntField("x", c.x), y = EditorGUILayout.DelayedIntField("y", c.y);
                int w = c.width, h = c.height;
                if (it.Kind != PxaPlanDocument.ItemKind.Point)
                {
                    w = EditorGUILayout.DelayedIntField("w", c.width);
                    h = EditorGUILayout.DelayedIntField("h", c.height);
                }
                EditorGUIUtility.labelWidth = 0;
                if (locked) return;
                if (x != c.x || y != c.y) Move(it.Id, x - c.x, y - c.y);
                if (w != c.width || h != c.height) Resize(it.Id, w, h);
            }
        }

        void Settings(bool show)
        {
            EditorGUILayout.Space(6);
            m_ShowSettings = EditorGUILayout.Foldout(m_ShowSettings, "Settings (this machine only)", true);
            if (!show) return;
            Pref(PxaCliRun.PrefNode, "Node", "node", "Node executable (≥ 22): a command on PATH or a full path");
            using (new EditorGUILayout.HorizontalScope())
            {
                Pref(PxaCliRun.PrefScript, "pxa script", "", "Path to skills/pxa/scripts/pxa.mjs; empty = a 'pxa' command on PATH");
                if (GUILayout.Button("…", GUILayout.Width(24)))
                {
                    var p = EditorUtility.OpenFilePanel("pxa.mjs", "", "mjs");
                    if (!string.IsNullOrEmpty(p)) EditorPrefs.SetString(PxaCliRun.PrefScript, p);
                }
            }
            Pref(PxaCliRun.PrefEnv, "Environment", "", "Extra variables for the build, e.g. CHROME=<path to chrome.exe>; PX_GPU=vulkan (Windows)");
            Pref(PxaLayoutTarget.PrefWorkspace, "Workspace", "", "pxa workspace folder; empty = found from the scene's output folder");
        }

        static void Pref(string key, string label, string def, string tip)
        {
            var v = EditorPrefs.GetString(key, def);
            var n = EditorGUILayout.TextField(new GUIContent(label, tip), v);
            if (n != v) EditorPrefs.SetString(key, n);
        }

        // ---- Scene view ----------------------------------------------------------------------------------------------

        void OnSceneGUI(SceneView sv)
        {
            if (m_Target == null || m_Target.Root == null || m_Session == null) return;
            int W = m_Target.Plan.Width, H = m_Target.Plan.Height;
            bool canEdit = !Busy && !EditorApplication.isPlaying;
            // the selected item's group members share its label (their corners often meet)
            var group = string.IsNullOrEmpty(m_Session.selected) || m_Target.Plan.Find(m_Session.selected) == null ? new List<string>() : m_Target.GroupOf(m_Session.selected);
            foreach (var it in m_Target.Plan.Items)
            {
                bool editable = m_Target.Editable.Contains(it.Id), sel = m_Session.selected == it.Id;
                var col = sel ? SelColor : editable ? EditColor : ReadColor;
                var c = Current(it.Id);
                var e = GetEdit(it.Id);
                Handles.color = col;
                if (it.Kind == PxaPlanDocument.ItemKind.Point)
                {
                    var p = m_Target.ToWorld(c.x, c.y, it.Plane);
                    float s = HandleUtility.GetHandleSize(p) * 0.08f;
                    Handles.DrawLine(p - Vector3.right * s, p + Vector3.right * s);
                    Handles.DrawLine(p - Vector3.up * s, p + Vector3.up * s);
                }
                else if (it.Kind == PxaPlanDocument.ItemKind.Outline)
                {
                    var b = it.PxBox(W, H);
                    double sx = e.W > 0 && b.width > 0 ? (double)e.W / b.width : 1, sy = e.H > 0 && b.height > 0 ? (double)e.H / b.height : 1;
                    var pts = it.PxPoints(W, H);
                    var wp = new Vector3[pts.Count + 1];
                    for (int i = 0; i < pts.Count; i++)
                        wp[i] = m_Target.ToWorld((float)(b.x + (pts[i].x - b.x) * sx + e.Dx), (float)(b.y + (pts[i].y - b.y) * sy + e.Dy), it.Plane);
                    wp[pts.Count] = wp[0];
                    Handles.DrawPolyLine(wp);
                }
                else
                {
                    var r = Corners(c, it.Plane);
                    Handles.DrawSolidRectangleWithOutline(r, new Color(col.r, col.g, col.b, sel ? 0.12f : 0.04f), col);
                }
                var tl = m_Target.ToWorld(c.x, c.y, it.Plane);
                if (sel) Handles.Label(tl, (e.IsEmpty ? "" : "● ") + string.Join(" + ", group), EditorStyles.miniBoldLabel);
                else if (editable && !group.Contains(it.Id)) Handles.Label(tl, (e.IsEmpty ? "" : "● ") + it.Id, EditorStyles.miniBoldLabel);

                // pick: a small dot at the item's centre
                var centre = m_Target.ToWorld(c.x + c.width * 0.5f, c.y + c.height * 0.5f, it.Plane);
                float size = HandleUtility.GetHandleSize(centre) * 0.06f;
                if (!sel && Handles.Button(centre, Quaternion.identity, size, size * 1.5f, Handles.DotHandleCap))
                {
                    m_Session.selected = it.Id;
                    Repaint();
                }
                if (!sel || !editable || !canEdit) continue;

                // move: drag the centre (whole px)
                EditorGUI.BeginChangeCheck();
                var moved = Handles.FreeMoveHandle(centre, size * 2f, Vector3.zero, Handles.RectangleHandleCap);
                if (EditorGUI.EndChangeCheck())
                {
                    var a = m_Target.ToPx(centre, it.Plane);
                    var bpx = m_Target.ToPx(moved, it.Plane);
                    int dx = Mathf.RoundToInt(bpx.x - a.x), dy = Mathf.RoundToInt(bpx.y - a.y);
                    if (dx != 0 || dy != 0) Move(it.Id, dx, dy);
                }
                if (it.Kind == PxaPlanDocument.ItemKind.Point) continue;
                // resize: drag the bottom-right corner
                var br = m_Target.ToWorld(c.x + c.width, c.y + c.height, it.Plane);
                EditorGUI.BeginChangeCheck();
                var nb = Handles.FreeMoveHandle(br, size * 1.5f, Vector3.zero, Handles.DotHandleCap);
                if (EditorGUI.EndChangeCheck())
                {
                    var p = m_Target.ToPx(nb, it.Plane);
                    int nw = Mathf.Max(1, Mathf.RoundToInt(p.x - c.x)), nh = Mathf.Max(1, Mathf.RoundToInt(p.y - c.y));
                    if (nw != c.width || nh != c.height) Resize(it.Id, nw, nh);
                }
            }
        }

        Vector3[] Corners(PxRect c, string plane) => new[]
        {
            m_Target.ToWorld(c.x, c.y, plane), m_Target.ToWorld(c.x + c.width, c.y, plane),
            m_Target.ToWorld(c.x + c.width, c.y + c.height, plane), m_Target.ToWorld(c.x, c.y + c.height, plane),
        };
    }
}
