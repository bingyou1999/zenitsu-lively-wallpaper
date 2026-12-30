using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

// Only numerical layout, short-lived events, an optional file-type alpha
// mask or a demo marker cross into the local rendering page.
internal sealed class ChargeState
{
    static readonly Regex triples = new Regex(@"\[(-?\d+),(-?\d+),(\d+)\]");
    static readonly Regex disappearance = new Regex(@"^\{""type"":""gone"",""x"":(-?\d+),""y"":(-?\d+),""size"":(\d+)(?:,""mask"":""([A-Za-z0-9+/]{768})"")?\}$");
    readonly List<Tuple<long,string>> events = new List<Tuple<long,string>>();
    string layout = "[]";
    long lastId;
    internal int Count { get; private set; }

    internal void Reset()
    {
        layout = "[]";
        Count = 0;
        events.Clear();
    }

    internal void Pulse(long now, int x, int y, int size, string mask = "")
    {
        lastId = Math.Max(lastId + 1, now);
        if (events.Count == 16) events.RemoveAt(0);
        events.Add(Tuple.Create(lastId, "[" + lastId + "," + x + "," + y + "," + size +
            (mask == "" ? "" : ",\"" + mask + "\"") + "]"));
    }

    internal void Demo(long now, int width, int height)
    {
        int cx = (int)Math.Round(width * 0.29), cy = (int)Math.Round(height * 0.43);
        var items = triples.Matches(layout);
        for (int ring = 0; ring <= 5; ++ring)
        {
            for (int i = 0; i < Math.Max(1, 8 * ring); ++i)
            {
                double a = i * Math.PI / Math.Max(1, 4 * ring);
                int x = cx + (int)Math.Round(Math.Cos(a) * 104 * ring);
                int y = cy + (int)Math.Round(Math.Sin(a) * 104 * ring);
                if (x < 55 || y < 55 || x > width - 55 || y > height - 110) continue;
                bool free = true;
                foreach (Match m in items)
                {
                    int radius = 56 + Int32.Parse(m.Groups[3].Value) / 2;
                    if (Math.Abs(x - Int32.Parse(m.Groups[1].Value)) < radius &&
                        Math.Abs(y - Int32.Parse(m.Groups[2].Value)) < radius + 25)
                    { free = false; break; }
                }
                if (free) { Pulse(now, x, y, 74, "demo"); return; }
            }
        }
        Pulse(now, cx, cy, 74, "demo");
    }

    internal bool Accept(string message, long now)
    {
        if (message.StartsWith("{\"type\":\"icons\",\"items\":[", StringComparison.Ordinal))
        {
            var coords = new List<string>();
            foreach (Match match in triples.Matches(message))
                coords.Add(match.Value);
            string data = "[" + String.Join(",", coords) + "]";
            if (layout == data) return false;
            Count = coords.Count;
            layout = data;
            return true;
        }
        Match gone = disappearance.Match(message);
        if (!gone.Success) return false;
        Pulse(now, Int32.Parse(gone.Groups[1].Value), Int32.Parse(gone.Groups[2].Value),
              Int32.Parse(gone.Groups[3].Value), gone.Groups[4].Value);
        return true;
    }

    internal bool Expire(long now)
    {
        return events.RemoveAll(e => now - e.Item1 >= 2000 || e.Item1 > now + 1000) > 0;
    }

    internal string Json(long now, int width, int height)
    {
        var list = new List<string>();
        foreach (var e in events) list.Add(e.Item2);
        return "{\"time\":" + now + ",\"width\":" + width + ",\"height\":" + height +
               ",\"icons\":" + layout + ",\"events\":[" + String.Join(",", list) + "]}";
    }
}

// A sign-in shortcut may run before Explorer or Lively restores the wallpaper.
// Wait for this session's player and the exact primary-screen project.
internal sealed class WallpaperBinding : IDisposable
{
    [DataContract]
    sealed class LayoutEntry
    {
        [DataMember] public string LivelyInfoPath { get; set; }
        [DataMember] public Display LivelyScreen { get; set; }
    }
    [DataContract]
    sealed class Display
    {
        [DataMember] public bool IsPrimary { get; set; }
    }

    readonly DataContractJsonSerializer reader = new DataContractJsonSerializer(typeof(LayoutEntry[]));
    const string StoreFamily = "12030rocksdanister.LivelyWallpaper_97hta09mmv6hy";
    readonly string desktop, store;
    readonly int session;
    Process lively, browser;

    internal WallpaperBinding(string local)
    {
        desktop = Path.Combine(local, "Lively Wallpaper");
        store = Path.Combine(local, "Packages", StoreFamily, @"LocalCache\Local\Lively Wallpaper");
        using (Process current = Process.GetCurrentProcess()) session = current.SessionId;
    }

    static bool LocalPath(string path)
    {
        if (String.IsNullOrEmpty(path) || path.Length < 4 || path[1] != ':' || path[2] != '\\' ||
            path.IndexOf(':', 2) >= 0 || path.IndexOf('/') >= 0 ||
            !String.Equals(Path.GetFullPath(path), path, StringComparison.OrdinalIgnoreCase))
            return false;
        string root = Path.GetPathRoot(path);
        if (new DriveInfo(root).DriveType != DriveType.Fixed) return false;
        string current = root;
        foreach (string part in path.Substring(root.Length).Split('\\'))
        {
            if (part.Length == 0 || part.EndsWith(".") || part.EndsWith(" ")) return false;
            current = Path.Combine(current, part);
            if ((File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0) return false;
        }
        return true;
    }

    // Only existing placeholders inside an imported copy of this project
    // can receive state. Check again at publish time, including on exit.
    internal static bool IsProject(string path)
    {
        if (!LocalPath(path)) return false;
        foreach (string name in new[] { "zenitsu.id", "index.html", "LivelyInfo.json", "light.js",
                                        "paths.js", "storm.js", "ink.js", "state.js", "state.json" })
        {
            var attr = File.GetAttributes(Path.Combine(path, name));
            if ((attr & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0) return false;
        }
        var marker = new FileInfo(Path.Combine(path, "zenitsu.id"));
        return marker.Length <= 128 &&
               File.ReadAllText(marker.FullName).Trim() == "zenitsu-lively-wallpaper-v1";
    }

    bool Running(ref Process cached, string name)
    {
        if (cached != null)
        {
            if (!cached.HasExited) return true;
            cached.Dispose();
            cached = null;
        }
        foreach (var candidate in Process.GetProcessesByName(name))
        {
            try
            {
                if (cached == null && candidate.SessionId == session && !candidate.HasExited)
                    cached = candidate;
            }
            catch (InvalidOperationException) { } // Player exited during enumeration.
            catch (System.ComponentModel.Win32Exception) { }
            finally { if (candidate != cached) candidate.Dispose(); }
        }
        return cached != null;
    }

    internal string Selected(bool appRunning, bool playerRunning, bool packaged)
    {
        if (!appRunning || !playerRunning) return null;
        try
        {
            string layout = Path.Combine(packaged ? store : desktop, "WallpaperLayout.json");
            if (!LocalPath(layout)) return null;
            using (var input = new FileStream(layout, FileMode.Open, FileAccess.Read,
                                             FileShare.ReadWrite | FileShare.Delete))
            {
                if (input.Length == 0 || input.Length > 1048576) return null;
                var entries = (LayoutEntry[])reader.ReadObject(input);
                if (entries == null) return null;
                foreach (var entry in entries)
                {
                    if (entry == null || entry.LivelyScreen == null || !entry.LivelyScreen.IsPrimary) continue;
                    string path = (entry.LivelyInfoPath ?? "").TrimEnd('\\');
                    // Store Lively can report the virtualized LocalAppData path.
                    if (packaged && path.StartsWith(desktop + "\\", StringComparison.OrdinalIgnoreCase))
                        path = store + path.Substring(desktop.Length);
                    return IsProject(path) ? path : null;
                }
            }
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        catch (System.Security.SecurityException) { }
        catch (ArgumentException) { }
        catch (NotSupportedException) { }
        catch (SerializationException) { }
        catch (System.Xml.XmlException) { }
        // The layout may be in the middle of a rewrite. Retry on the next poll.
        return null;
    }

    internal string Current()
    {
        try
        {
            if (!Running(ref lively, "Lively") || !Running(ref browser, "Lively.Player.WebView2")) return null;
            bool packaged = false;
            if (File.Exists(Path.Combine(store, "WallpaperLayout.json")))
            {
                string exe = lively.MainModule.FileName;
                packaged = exe.IndexOf(@"\12030rocksdanister.LivelyWallpaper_", StringComparison.OrdinalIgnoreCase) >= 0;
            }
            return Selected(true, true, packaged);
        }
        catch (InvalidOperationException) { Dispose(); }
        catch (System.ComponentModel.Win32Exception) { Dispose(); }
        return null;
    }

    public void Dispose()
    {
        if (lively != null) lively.Dispose();
        if (browser != null) browser.Dispose();
        lively = browser = null;
    }
}

internal sealed class ThunderTray : ApplicationContext
{
    const string Channel = @"Local\Zenitsu.Ink.3E214317";
    string target;
    readonly WallpaperBinding binding = new WallpaperBinding(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr handle);
    readonly NotifyIcon tray = new NotifyIcon();
    readonly ContextMenuStrip menu = new ContextMenuStrip();
    readonly Icon symbol = DrawBolt();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 32 };
    readonly EventWaitHandle demo, quit;
    readonly ChargeState state = new ChargeState();
    readonly Queue<string> incoming = new Queue<string>();
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly ToolStripMenuItem enabled = new ToolStripMenuItem("桌面图标电流") { CheckOnClick = true, Checked = true };
    readonly ToolStripMenuItem preview = new ToolStripMenuItem("预览雷击消散");
    long nextWrite, nextCheck;
    int width, height, generation;
    bool closed;
    DesktopIcons tracker;

    static Icon DrawBolt()
    {
        using (var bitmap = new Bitmap(48, 48))
        using (var g = Graphics.FromImage(bitmap))
        using (var outline = new Pen(Color.FromArgb(11, 25, 54), 5) { LineJoin = LineJoin.Round })
        using (var fill = new LinearGradientBrush(new Rectangle(0, 0, 48, 48),
            Color.FromArgb(224, 255, 255), Color.FromArgb(28, 181, 255), 85f))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.FillEllipse(Brushes.MidnightBlue, 1, 1, 46, 46);
            using (var edge = new Pen(Color.Gold, 3)) g.DrawEllipse(edge, 3, 3, 42, 42);
            Point[] bolt = { new Point(25, 4), new Point(39, 4), new Point(26, 19),
                             new Point(40, 19), new Point(12, 44), new Point(20, 26),
                             new Point(8, 26) };
            g.DrawPolygon(outline, bolt);
            g.FillPolygon(fill, bolt);
            IntPtr icon = bitmap.GetHicon();
            try { using (var borrowed = Icon.FromHandle(icon)) return (Icon)borrowed.Clone(); }
            finally { DestroyIcon(icon); }
        }
    }

    ThunderTray(EventWaitHandle demo, EventWaitHandle quit)
    {
        this.demo = demo;
        this.quit = quit;
        menu.Items.Add(preview);
        menu.Items.Add(enabled);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出图标助手", null, delegate { ExitThread(); });
        enabled.CheckedChanged += delegate { RefreshBinding(); };
        preview.Click += delegate { Preview(); };
        tray.DoubleClick += delegate { Preview(); };
        tray.ContextMenuStrip = menu;
        tray.Icon = symbol;
        RefreshBinding();
        tray.Visible = true;
        timer.Tick += Tick;
        timer.Start();
    }

    void RefreshBinding()
    {
        string selected = enabled.Checked ? binding.Current() : null;
        bool track = selected != null;
        if (tracker != null && !String.Equals(selected, target, StringComparison.OrdinalIgnoreCase))
            Track(false); // Clear the old copy before adopting a new import.
        target = selected;
        if (track && tracker == null) Track(true);
        preview.Enabled = track;
        timer.Interval = track ? 32 : 1500;
        if (!track)
            tray.Text = enabled.Checked ? "雷电图标 · 等待 Lively 原画版" : "雷电图标 · 已暂停";
        nextCheck = clock.ElapsedMilliseconds + 1400;
    }

    void Track(bool on)
    {
        int current = ++generation;
        if (tracker != null) { tracker.Dispose(); tracker = null; }
        lock (incoming) incoming.Clear();
        state.Reset();
        Publish();
        if (!on) return;
        tracker = new DesktopIcons(delegate(string message)
        {
            lock (incoming)
                if (generation == current) incoming.Enqueue(message);
        });
        tracker.Start();
    }

    void Preview()
    {
        if (tracker == null) return;
        state.Demo(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), width, height);
        Publish();
    }

    void Tick(object sender, EventArgs args)
    {
        if (quit.WaitOne(0)) { ExitThread(); return; }
        long elapsed = clock.ElapsedMilliseconds;
        bool check = elapsed >= nextCheck;
        if (check) RefreshBinding();
        if (demo.WaitOne(0)) Preview();
        if (tracker == null) return;
        bool changed = elapsed >= nextWrite;
        if (check)
        {
            var b = Screen.PrimaryScreen.Bounds;
            changed |= b.Width != width || b.Height != height;
        }
        long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        lock (incoming)
            while (incoming.Count != 0) changed |= state.Accept(incoming.Dequeue(), now);
        if (changed | state.Expire(now)) Publish();
    }

    // Same-volume rename ensures a poll can never see a half-written script.
    void WriteAtomic(string name, string data)
    {
        string dest = Path.Combine(target, name);
        string stage = dest + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var output = new FileStream(stage, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            using (var writer = new StreamWriter(output, new UTF8Encoding(false))) writer.Write(data);
            File.Replace(stage, dest, null);
        }
        finally { if (File.Exists(stage)) File.Delete(stage); }
    }

    bool Publish()
    {
        var b = Screen.PrimaryScreen.Bounds;
        width = b.Width;
        height = b.Height;
        string json = state.Json(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), width, height);
        try
        {
            if (!WallpaperBinding.IsProject(target)) return false;
            WriteAtomic("state.json", json);
            WriteAtomic("state.js", "window.receiveCharge(" + json + ");\n");
            tray.Text = enabled.Checked ? "原画版 · 已定位 " + state.Count + " 个图标" : "原画版 · 已暂停";
            nextWrite = clock.ElapsedMilliseconds + 20000;
            return true;
        }
        catch (Exception)
        {
            tray.Text = "原画版 · 无法写入壁纸目录";
            nextWrite = clock.ElapsedMilliseconds + 2000;
            return false;
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing && !closed)
        {
            closed = true;
            timer.Dispose();
            binding.Dispose();
            ++generation;
            if (tracker != null)
            {
                tracker.Dispose();
                state.Reset();
                for (int i = 0; i < 3 && !Publish(); ++i) Thread.Sleep(35);
            }
            tray.Visible = false;
            tray.Dispose();
            menu.Dispose();
            symbol.Dispose();
        }
        base.Dispose(disposing);
    }

    [STAThread]
    static int Main(string[] args)
    {
        Thread.CurrentThread.CurrentCulture = CultureInfo.InvariantCulture;
        // Double-click and optional sign-in shortcut have the same behaviour.
        bool follow = args.Length == 0 || (args.Length == 1 && args[0] == "--follow");
        using (var demo = new EventWaitHandle(false, EventResetMode.AutoReset, Channel + ".Demo"))
        using (var quit = new EventWaitHandle(false, EventResetMode.AutoReset, Channel + ".Exit"))
        {
            bool first;
            using (var mutex = new Mutex(true, Channel, out first))
            {
                if (!first)
                {
                    if (args.Length == 1 && args[0] == "--exit") quit.Set();
                    if (args.Length == 1 && args[0] == "--demo") demo.Set();
                    return 0;
                }
                try
                {
                    if (!follow) return 0;
                    SetProcessDpiAwarenessContext(new IntPtr(-4));
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    using (var app = new ThunderTray(demo, quit))
                    {
                        Application.Run(app);
                    }
                    return 0;
                }
                finally { mutex.ReleaseMutex(); }
            }
        }
    }
}
