using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Accessibility;

// Explorer owns the icons. Read their screen rectangles through MSAA and
// correlate disappearing entries with directory notifications. No input hooks,
// writes, file contents, or file names sent to the renderer.
public sealed class DesktopIcons : IDisposable
{
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr hwnd,
        int message, IntPtr wParam, IntPtr lParam, int flags, int timeout, out IntPtr result);
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr hwnd,
        uint id, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IAccessible list);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct ShellInfo
    {
        internal IntPtr icon;
        internal int index;
        internal uint attributes;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] internal string display;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] internal string kind;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr SHGetFileInfo(string extension, uint attributes, out ShellInfo info, uint size, uint flags);
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr icon);
    readonly Dictionary<string, Task<string>> masks = new Dictionary<string, Task<string>>();
    static readonly HashSet<string> formats = new HashSet<string>(
        ".txt .doc .docx .pdf .ppt .pptx .xlsx .xls .csv .zip .7z .rar .md .jpg .png .jpeg .gif .webp .bmp .mp4 .mp3 .wav .mkv .psd .rtf .html .json .xml".Split(' '));

    internal string Silhouette(string name, int timeoutMs = 35)
    {
        // Get the registered icon using only the file type. Never open the
        // original path, resolve a shortcut or use thumbnail APIs.
        string ext = Path.GetExtension(name).ToLowerInvariant();
        if (!formats.Contains(ext)) return null;
        Task<string> pending;
        if (!masks.TryGetValue(ext, out pending))
            masks[ext] = pending = Task.Run(() => LoadMask(ext));
        // Cold shell icon loading can take longer than the entire animation.
        // Fall back immediately if slow, retaining the cached result for next time.
        return pending.Wait(timeoutMs) ? pending.Result : null;
    }

    static string LoadMask(string ext)
    {
        try
        {
            ShellInfo info;
            // FILE_ATTRIBUTE_NORMAL, SHGFI_ICON | SHGFI_USEFILEATTRIBUTES
            if (SHGetFileInfo(ext, 0x80, out info, (uint)Marshal.SizeOf(typeof(ShellInfo)), 0x110) == IntPtr.Zero ||
                info.icon == IntPtr.Zero) return null;
            try
            {
                using (var icon = Icon.FromHandle(info.icon))
                using (var source = icon.ToBitmap())
                using (var small = new Bitmap(24, 24))
                {
                    using (var g = Graphics.FromImage(small))
                    {
                        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                        g.DrawImage(source, 0, 0, 24, 24);
                    }
                    var alpha = new byte[576];
                    int visible = 0;
                    for (int i = 0; i < alpha.Length; ++i)
                    {
                        alpha[i] = small.GetPixel(i % 24, i / 24).A;
                        if (alpha[i] > 80) visible++;
                    }
                    if (visible < 16 || visible > 560) return null;
                    return Convert.ToBase64String(alpha);
                }
            }
            finally { DestroyIcon(info.icon); }
        }
        catch (Exception) { return null; }
    }

    internal sealed class Item
    {
        internal string Label;
        internal int X, Y, Size;
    }

    static IntPtr IconList()
    {
        IntPtr zero = IntPtr.Zero, shell = GetShellWindow();
        if (shell == zero) return zero;
        IntPtr view = FindWindowEx(shell, zero, "SHELLDLL_DefView", null);
        IntPtr worker = zero;
        while (view == zero && (worker = FindWindowEx(zero, worker, "WorkerW", null)) != zero)
            view = FindWindowEx(worker, zero, "SHELLDLL_DefView", null);
        return view == zero ? zero : FindWindowEx(view, zero, "SysListView32", null);
    }

    static int Count(IntPtr hwnd)
    {
        IntPtr result;
        // LVM_GETITEMCOUNT excludes the hidden header child of the list.
        return SendMessageTimeout(hwnd, 0x1004, IntPtr.Zero, IntPtr.Zero, 2, 200, out result)
            == IntPtr.Zero ? -1 : result.ToInt32();
    }

    static List<Item> Snapshot()
    {
        var result = new List<Item>();
        IntPtr hwnd = IconList();
        if (hwnd == IntPtr.Zero) return null;
        if (!IsWindowVisible(hwnd)) return result;
        int count = Count(hwnd);
        if (count < 0) return null;
        if (count == 0) return result;
        Guid iid = typeof(IAccessible).GUID;
        IAccessible list;
        if (AccessibleObjectFromWindow(hwnd, 0xfffffffc, ref iid, out list) != 0 || list == null)
            return null;
        try
        {
            double scale = Math.Max(1.0, GetDpiForWindow(hwnd) / 96.0);
            int shortest = Int32.MaxValue;
            for (int id = 1; id <= count; id++)
            {
                int x, y, w, h;
                list.accLocation(out x, out y, out w, out h, id);
                if (w <= 0 || h <= 0) continue;
                shortest = Math.Min(h, shortest);
                result.Add(new Item { Label = list.get_accName(id) ?? "", X = x + w / 2, Y = y, Size = w });
            }
            // Retry if Explorer was rearranging the list in the middle of this scan.
            if (Count(hwnd) != count || !IsWindowVisible(hwnd)) return null;
            // MSAA's rectangle includes the label. Use the shortest item to
            // estimate one line of text plus padding, even for wrapped labels.
            int side = Math.Max((int)(16 * scale), shortest - (int)Math.Round(21 * scale));
            foreach (var item in result)
            {
                item.Size = Math.Min(item.Size, side);
                item.Y += (int)Math.Round(2 * scale + item.Size / 2.0);
            }
            return result;
        }
        finally { Marshal.ReleaseComObject(list); }
    }

    internal static string Coordinates(List<Item> items)
    {
        var json = new StringBuilder("{\"type\":\"icons\",\"items\":[");
        foreach (var item in items)
        {
            if (json[json.Length - 1] == ']') json.Append(',');
            json.Append('[').Append(item.X).Append(',').Append(item.Y).Append(',').Append(item.Size).Append(']');
        }
        return json.Append("]}").ToString();
    }

    // Match the label missing from the refreshed view. The shell sometimes
    // hides a known extension (especially .lnk), and duplicate labels can exist.
    internal static Item Removed(List<Item> before, List<Item> after, string name)
    {
        string stem = Path.GetFileNameWithoutExtension(name);
        foreach (string candidate in new[] { name, stem })
        {
            if (String.IsNullOrEmpty(candidate)) continue;
            var lost = before.FindAll(i => String.Equals(i.Label, candidate, StringComparison.OrdinalIgnoreCase));
            if (lost.Count == 0) continue;
            foreach (var item in after)
            {
                if (!String.Equals(item.Label, candidate, StringComparison.OrdinalIgnoreCase)) continue;
                int index = lost.FindIndex(i => i.X == item.X && i.Y == item.Y);
                if (index >= 0) lost.RemoveAt(index);
                else if (lost.Count != 0) lost.RemoveAt(0);
            }
            if (lost.Count == 1) return lost[0];
        }
        return null;
    }

    // Watcher notifications and Explorer layout changes can arrive in either
    // order. Hold changed layouts for a short overlap and consume a hit once.
    internal sealed class History
    {
        readonly List<Tuple<long, List<Item>>> recent = new List<Tuple<long, List<Item>>>();
        List<Item> previous = new List<Item>();
        internal void Update(List<Item> current, long now)
        {
            recent.RemoveAll(s => now - s.Item1 > 1800);
            bool changed = current.Count != previous.Count;
            for (int i = 0; !changed && i < current.Count; ++i)
                changed = current[i].Label != previous[i].Label;
            if (changed && previous.Count > 0)
            {
                recent.Insert(0, Tuple.Create(now, previous));
                if (recent.Count > 12) recent.RemoveAt(12);
            }
            previous = current;
        }
        internal Item Take(string name)
        {
            foreach (var snapshot in recent)
            {
                Item hit = Removed(snapshot.Item2, previous, name);
                if (hit == null) continue;
                foreach (var other in recent)
                {
                    Item duplicate = Removed(other.Item2, previous, name);
                    if (duplicate != null) other.Item2.Remove(duplicate);
                }
                return hit;
            }
            return null;
        }
    }

    readonly Action<string> emit;
    readonly HashSet<string> deleted = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    readonly List<FileSystemWatcher> watchers = new List<FileSystemWatcher>();
    volatile bool stopped;
    bool started, dirty;

    public DesktopIcons(Action<string> emit)
    {
        if (emit == null) throw new ArgumentNullException("emit");
        this.emit = emit;
    }

    public void Start()
    {
        lock (deleted)
        {
            if (stopped || started) return;
            started = true;
            var thread = new Thread(Run) { IsBackground = true, Name = "Desktop icons" };
            thread.SetApartmentState(ApartmentState.MTA);
            thread.Start();
        }
    }

    void Changed(object sender, FileSystemEventArgs args)
    {
        lock (deleted)
        {
            if (stopped) return;
            if (args.ChangeType == WatcherChangeTypes.Deleted && !String.IsNullOrEmpty(args.Name))
                deleted.Add(args.Name);
            dirty = true;
            Monitor.Pulse(deleted);
        }
    }

    void Watch(Environment.SpecialFolder folder)
    {
        try
        {
            string path = Environment.GetFolderPath(folder);
            if (!Directory.Exists(path)) return;
            var watcher = new FileSystemWatcher(path);
            watchers.Add(watcher);
            watcher.NotifyFilter = NotifyFilters.DirectoryName | NotifyFilters.FileName;
            watcher.Deleted += Changed;
            watcher.Created += Changed;
            watcher.Renamed += Changed;
            watcher.EnableRaisingEvents = true;
        }
        catch (Exception) { /* Optional redirected or inaccessible desktop. */ }
    }

    void Run()
    {
        var timer = Stopwatch.StartNew();
        var history = new History();
        var pending = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
        string last = null;
        long nextSend = 0;
        int wait = 0;
        try
        {
            Silhouette("placeholder.txt", 0);
            Watch(Environment.SpecialFolder.DesktopDirectory);
            Watch(Environment.SpecialFolder.CommonDesktopDirectory);
            while (!stopped)
            {
                lock (deleted)
                {
                    if (!dirty && !stopped && wait > 0) Monitor.Wait(deleted, wait);
                    if (stopped) break;
                    if (dirty) Monitor.Wait(deleted, 15);
                    dirty = false;
                    foreach (var name in deleted) pending[name] = timer.ElapsedMilliseconds + 1800;
                    deleted.Clear();
                }
                try
                {
                    var current = Snapshot();
                    if (stopped) break;
                    if (current == null) { wait = pending.Count > 0 ? 65 : 1000; continue; }
                    long now = timer.ElapsedMilliseconds;
                    history.Update(current, now);
                    long lookupDeadline = now + 35;
                    foreach (var name in new List<string>(pending.Keys))
                    {
                        if (now > pending[name]) { pending.Remove(name); continue; }
                        var item = history.Take(name);
                        if (item == null) continue;
                        pending.Remove(name);
                        string mask = Silhouette(name, (int)Math.Max(0, lookupDeadline - timer.ElapsedMilliseconds));
                        emit("{\"type\":\"gone\",\"x\":" + item.X + ",\"y\":" + item.Y +
                             ",\"size\":" + item.Size + (mask == null ? "" : ",\"mask\":\"" + mask + "\"") + "}");
                    }
                    string message = Coordinates(current);
                    if (message != last || now >= nextSend)
                    {
                        emit(message);
                        last = message;
                        nextSend = now + 4500;
                    }
                    wait = pending.Count == 0 ? 1250 : 45;
                }
                catch (Exception) { wait = 1000; } // Explorer or the renderer may be restarting.
            }
        }
        finally { foreach (var watcher in watchers) watcher.Dispose(); }
    }

    public void Dispose()
    {
        lock (deleted)
        {
            stopped = true;
            Monitor.Pulse(deleted);
        }
    }
}
