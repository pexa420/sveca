// Sveca.exe: a WebView2 window around app/. It also keeps the beat, listens for shortcuts everywhere,
// and turns into a small window that stays above the others.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Windows.Foundation;
using Windows.Media.Control;
using Windows.Storage.Streams;

static class Program
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);

    public static readonly int ShowYourself = RegisterWindowMessage("Sveca.otvori");

    [STAThread]
    static void Main(string[] args)
    {
        string docs = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        string root = Path.GetFullPath(args.Length > 0 ? args[0] : Path.Combine(docs, "Sveca"));
        bool first;
        // Two windows over the same folder would overwrite each other.
        using (new Mutex(true, @"Local\Sveca" + root.ToLowerInvariant().GetHashCode(), out first))
        {
            if (!first)
            {
                AllowSetForegroundWindow(-1);
                PostMessage((IntPtr)0xffff, ShowYourself, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Application.EnableVisualStyles();
            Application.Run(new Window(root, args.Length > 0, Path.Combine(docs, "Rokovnik", "rokovnik.json")));
        }
    }
}

static class Disk
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool MoveFileEx(string from, string to, int flags);

    // OneDrive or antivirus may hold a file for a moment.
    public static string Read(string path)
    {
        for (int tries = 0; ; tries++)
        {
            try
            {
                using (var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var r = new StreamReader(f, Encoding.UTF8))
                    return r.ReadToEnd();
            }
            catch (FileNotFoundException) { throw; }
            catch (IOException)
            {
                if (tries == 20) throw;
                Thread.Sleep(50);
            }
        }
    }

    // Write aside, then swap in one step: a crash mid-write can never leave half a file.
    public static void Save(string path, string text)
    {
        string tmp = path + ".tmp";
        File.WriteAllText(tmp, text);
        for (int tries = 0; !MoveFileEx(tmp, path, 1 | 8); tries++)
        {
            if (tries == 20) throw new IOException(new System.ComponentModel.Win32Exception().Message);
            Thread.Sleep(50);
        }
    }
}


class Window : Form
{
    const string Origin = "https://sveca.example/";

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int value, int size);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, int mods, int key);
    [DllImport("user32.dll")] static extern bool FlashWindowEx(ref Flash f);
    [DllImport("user32.dll")] static extern int GetDpiForWindow(IntPtr h);
    struct Flash { public int Size; public IntPtr Window; public int Flags, Count, Timeout; }

    static readonly string[] Keys_ = { "pauza", "odmor", "ugao" };
    static readonly Keys[] Letters = { Keys.P, Keys.O, Keys.U }; // free on the Serbian layouts, where Ctrl+Alt is AltGr

    readonly string root, state, planner;
    readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill };
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    readonly System.Windows.Forms.Timer beat = new System.Windows.Forms.Timer { Interval = 500 };
    readonly List<string> taken = new List<string>();
    bool done, small;
    Rectangle full;
    bool wasMax;
    TaskCompletionSource<bool> closing;

    string BoundsFile { get { return Path.Combine(state, "prozor.txt"); } }
    string CornerFile { get { return Path.Combine(state, "ugao.txt"); } }
    string LookFile { get { return Path.Combine(state, "izgled.txt"); } }

    public Window(string root, bool custom, string planner)
    {
        this.root = root;
        this.planner = planner;
        // A custom data folder keeps its own browser profile, so it never touches the everyday one.
        state = custom ? Path.Combine(root, ".stanje") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Sveca");
        Directory.CreateDirectory(root);
        Directory.CreateDirectory(state);
        Text = "Sveća";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MinimumSize = new System.Drawing.Size(760, 560);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        Where();
        if (File.Exists(LookFile)) { string s = File.ReadAllText(LookFile); Look(s[0] == '1', s.Substring(1)); }
        beat.Tick += (s, e) => Post(new { tick = true });
        Load += (s, e) => Start();
    }

    void Post(object o) { if (!IsDisposed && web.CoreWebView2 != null) web.CoreWebView2.PostWebMessageAsJson(json.Serialize(o)); }

    static int[] Numbers(string file)
    {
        return File.Exists(file) ? Regex.Matches(File.ReadAllText(file), "-?\\d+").Cast<Match>().Select(m => int.Parse(m.Value)).ToArray() : new int[0];
    }

    // The window opens where it was closed, unless that screen is gone.
    void Where()
    {
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new System.Drawing.Size(area.Width * 68 / 100, area.Height * 80 / 100);
        var v = Numbers(BoundsFile);
        if (v.Length < 5) return;
        var r = new Rectangle(v[0], v[1], v[2], v[3]);
        if (!Screen.AllScreens.Any(s => s.WorkingArea.IntersectsWith(r))) return;
        StartPosition = FormStartPosition.Manual;
        Bounds = r;
        if (v[4] == 1) WindowState = FormWindowState.Maximized;
    }

    async void Start()
    {
        for (int i = 0; i < Letters.Length; i++)
            if (!RegisterHotKey(Handle, i + 1, 0x4003, (int)Letters[i])) taken.Add(Keys_[i]);
        try
        {
            // The app's own files change on update, so they must never come from a stale cache.
            // Sound may start on its own: a bell or rain can follow a shortcut pressed in another program.
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(state, "WebView2"),
                new CoreWebView2EnvironmentOptions("--disable-http-cache --autoplay-policy=no-user-gesture-required", "sr-Latn-RS"));
            await web.EnsureCoreWebView2Async(env);
        }
        catch (Exception x)
        {
            MessageBox.Show("Sveća ne može da se pokrene:\n" + x.Message, "Sveća");
            done = true;
            Close();
            return;
        }
        var core = web.CoreWebView2;
        var set = core.Settings;
        set.AreDefaultContextMenusEnabled = false;
        set.AreBrowserAcceleratorKeysEnabled = false;
        set.AreDevToolsEnabled = false;
        set.IsZoomControlEnabled = false;
        set.IsPinchZoomEnabled = false;
        set.IsStatusBarEnabled = false;
        set.IsSwipeNavigationEnabled = false;
        set.IsGeneralAutofillEnabled = false;
        set.IsNonClientRegionSupportEnabled = true; // the small window is dragged by its face
        core.SetVirtualHostNameToFolderMapping("sveca.example",
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app"), CoreWebView2HostResourceAccessKind.DenyCors);
        core.NavigationStarting += (s, e) => e.Cancel = !e.Uri.StartsWith(Origin);
        core.NewWindowRequested += (s, e) => e.Handled = true;
        core.PermissionRequested += (s, e) => e.State = CoreWebView2PermissionState.Deny;
        core.ProcessFailed += (s, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) { Small(false); core.Reload(); } };
        core.WebMessageReceived += OnMessage;
        core.Navigate(Origin + "index.html");
        web.Focus();
        beat.Start();
    }

    async void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!e.Source.StartsWith(Origin)) return;
        var msg = json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
        object result = null;
        string error = null;
        try { result = await Call((string)msg["m"], (ArrayList)msg["a"]); }
        catch (Exception x) { error = x.Message; }
        Post(new { id = msg["id"], r = result, e = error });
    }

    async Task<object> Call(string method, ArrayList a)
    {
        switch (method)
        {
            case "read": return File.Exists(At(a[0])) ? Disk.Read(At(a[0])) : null;
            case "write": Disk.Save(At(a[0]), (string)a[1]); return null;
            case "copy": File.Copy(At(a[0]), At(a[1]), true); return null;
            case "rokovnik": return File.Exists(planner) ? Disk.Read(planner) : null; // only ever read
            case "keys": return taken;
            case "music": return await Music.Now();
            case "cover": return await Music.Cover();
            case "musicDo": await Music.Do((string)a[0]); return null;
            case "musicOpen": await Music.Open((string)a[0]); return null;
            case "musicList": return await Music.Page((string)a[0], (string)a[1]);
            case "title": Text = (string)a[0]; return null;
            case "mini": Small((bool)a[0]); return null;
            case "attention":
                var f = new Flash { Window = Handle, Flags = 3 | 12, Count = 5 };
                f.Size = Marshal.SizeOf(f);
                FlashWindowEx(ref f);
                return null;
            case "look":
                Look((bool)a[0], (string)a[1]);
                File.WriteAllText(LookFile, ((bool)a[0] ? "1" : "0") + (string)a[1]);
                return null;
            case "close": closing.TrySetResult((bool)a[0]); return null;
        }
        throw new ArgumentException(method);
    }

    // Every path that comes from the page stays inside the data folder.
    string At(object relative)
    {
        string p = Path.GetFullPath(Path.Combine(root, (string)relative));
        if (!p.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException((string)relative);
        return p;
    }

    void Small(bool on)
    {
        if (on == small) return;
        if (on)
        {
            if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9);
            wasMax = WindowState == FormWindowState.Maximized;
            full = wasMax ? RestoreBounds : Bounds;
            WindowState = FormWindowState.Normal;
            MinimumSize = System.Drawing.Size.Empty;
            FormBorderStyle = FormBorderStyle.None;
            float s = GetDpiForWindow(Handle) / 96f;
            var size = new System.Drawing.Size((int)(330 * s), (int)(112 * s));
            var area = Screen.FromControl(this).WorkingArea;
            var at = new System.Drawing.Point(area.Right - size.Width - (int)(18 * s), area.Bottom - size.Height - (int)(18 * s));
            var v = Numbers(CornerFile);
            if (v.Length == 2 && Screen.AllScreens.Any(x => x.WorkingArea.Contains(v[0] + size.Width / 2, v[1] + size.Height / 2))) at = new System.Drawing.Point(v[0], v[1]);
            Bounds = new Rectangle(at, size);
            TopMost = true;
            small = true;
        }
        else
        {
            File.WriteAllText(CornerFile, Left + " " + Top);
            small = false;
            TopMost = false;
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = full;
            MinimumSize = new System.Drawing.Size(760, 560);
            if (wasMax) WindowState = FormWindowState.Maximized;
        }
        int round = on ? 2 : 0;
        DwmSetWindowAttribute(Handle, 33, ref round, 4);
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg == 0x312) Post(new { key = Keys_[(int)m.WParam - 1] });
        if (m.Msg != Program.ShowYourself) return;
        if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9);
        SetForegroundWindow(Handle);
    }

    void Look(bool dark, string hex)
    {
        Color c = ColorTranslator.FromHtml(hex);
        BackColor = c;
        web.DefaultBackgroundColor = c;
        int on = dark ? 1 : 0, rgb = c.R | c.G << 8 | c.B << 16;
        DwmSetWindowAttribute(Handle, 20, ref on, 4);
        DwmSetWindowAttribute(Handle, 35, ref rgb, 4);
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        bool max = small ? wasMax : WindowState == FormWindowState.Maximized;
        var r = small ? full : WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        File.WriteAllText(BoundsFile, string.Join(" ", r.X, r.Y, r.Width, r.Height, max ? 1 : 0));
        if (small) File.WriteAllText(CornerFile, Left + " " + Top);
        // Cancelling during shutdown would block Windows itself; autosave is at most 15 seconds behind.
        if (done || web.CoreWebView2 == null || e.CloseReason == CloseReason.WindowsShutDown) return;
        e.Cancel = true;
        if (closing == null) SaveAndClose();
    }

    async void SaveAndClose()
    {
        closing = new TaskCompletionSource<bool>();
        Post(new { close = true });
        bool saved = await Task.WhenAny(closing.Task, Task.Delay(5000)) == closing.Task && closing.Task.Result;
        done = saved || MessageBox.Show(this, "Poslednje izmene nisu sačuvane. Zatvoriti ipak?", "Sveća",
            MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes;
        closing = null;
        if (done) Close();
    }
}

// Spotify on this computer: Windows knows what it plays and passes on the buttons, links start songs.
static class Music
{
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int process);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);

    static GlobalSystemMediaTransportControlsSessionManager manager;

    static async Task<GlobalSystemMediaTransportControlsSession> Session()
    {
        if (manager == null) manager = await Wait(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        return manager.GetSessions().FirstOrDefault(s => s.SourceAppUserModelId.IndexOf("spotify", StringComparison.OrdinalIgnoreCase) >= 0);
    }

    public static async Task<object> Now()
    {
        var s = await Session();
        if (s == null) return null;
        var p = await Wait(s.TryGetMediaPropertiesAsync());
        return p == null || p.Title == "" ? null : new { title = p.Title, by = p.Artist, on = s.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing };
    }

    public static async Task<string> Cover()
    {
        var s = await Session();
        var p = s == null ? null : await Wait(s.TryGetMediaPropertiesAsync());
        if (p == null || p.Thumbnail == null) return "";
        using (var stream = await Wait(p.Thumbnail.OpenReadAsync()))
        {
            var reader = new DataReader(stream.GetInputStreamAt(0));
            var bytes = new byte[await Wait(reader.LoadAsync((uint)stream.Size))];
            reader.ReadBytes(bytes);
            return (bytes.Length > 1 && bytes[0] == 0x89 ? "image/png" : "image/jpeg") + ";base64," + Convert.ToBase64String(bytes);
        }
    }

    public static async Task Do(string command)
    {
        var s = await Session();
        if (s == null) return;
        if (command == "play") await Wait(s.TryPlayAsync());
        else if (command == "pause") await Wait(s.TryPauseAsync());
        else if (command == "next") await Wait(s.TrySkipNextAsync());
        else if (command == "prev") await Wait(s.TrySkipPreviousAsync());
    }

    static bool SpotifyInFront()
    {
        int id;
        GetWindowThreadProcessId(GetForegroundWindow(), out id);
        try { using (var p = Process.GetProcessById(id)) return p.ProcessName.Equals("Spotify", StringComparison.OrdinalIgnoreCase); }
        catch (ArgumentException) { return false; }
    }

    public static async Task Open(string uri)
    {
        bool search = Regex.IsMatch(uri, @"^spotify:search:[A-Za-z0-9%._~!*'()-]+$");
        if (!search && !Regex.IsMatch(uri, @"^spotify:track:\w{22}(\?context=spotify:(playlist|album):\w{22})?$")) throw new ArgumentException(uri);
        bool before = SpotifyInFront();
        Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
        if (search || before) return;
        // Spotify comes to the front with every link; a song should not interrupt what is on the screen.
        for (int i = 0, calm = 0; i < 80 && calm < 12; i++)
        {
            await Task.Delay(120);
            if (SpotifyInFront()) { ShowWindow(GetForegroundWindow(), 6); calm = 1; }
            else if (calm > 0) calm++;
        }
    }

    // The data of the public embed page; nothing but the id from the link is sent.
    public static async Task<string> Page(string type, string id)
    {
        if (!Regex.IsMatch(type, "^(track|playlist|album)$") || !Regex.IsMatch(id, "^[A-Za-z0-9]{22}$")) throw new ArgumentException(id);
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        using (var web = new WebClient { Encoding = Encoding.UTF8 })
        {
            web.Headers[HttpRequestHeader.UserAgent] = "Mozilla/5.0";
            string html = await web.DownloadStringTaskAsync("https://open.spotify.com/embed/" + type + "/" + id);
            var m = Regex.Match(html, "<script id=\"__NEXT_DATA__\"[^>]*>(.*?)</script>", RegexOptions.Singleline);
            if (!m.Success) throw new InvalidDataException();
            return m.Groups[1].Value;
        }
    }

    // The stock WinRT awaiter needs the Windows SDK to compile; this does not.
    static Task<T> Wait<T>(IAsyncOperation<T> operation)
    {
        var t = new TaskCompletionSource<T>();
        operation.Completed = (op, status) =>
        {
            if (status == AsyncStatus.Completed) t.SetResult(op.GetResults());
            else t.SetException(op.ErrorCode ?? new OperationCanceledException());
        };
        return t.Task;
    }
}
