"""Windows client capture and foreground-only, window-addressed report gestures."""
import ctypes as c
from ctypes import wintypes as w
from contextlib import contextmanager
import struct
import sys

from PIL import Image

from .auto import CaptureError
from .reader import check_cancel

TITLE = '新三国：荣耀再起'
CLASS = 'UnityWndClass'


class NotVisible(CaptureError):
    """The user may need time to bring the client to the front."""


class Process(c.Structure):
    _fields_ = [('size', w.DWORD), ('usage', w.DWORD), ('pid', w.DWORD),
                ('heap', c.c_size_t), ('module', w.DWORD), ('threads', w.DWORD),
                ('parent', w.DWORD), ('priority', w.LONG), ('flags', w.DWORD),
                ('name', w.WCHAR * 260)]


def game_processes():
    kernel = c.WinDLL('kernel32')
    kernel.CreateToolhelp32Snapshot.restype = w.HANDLE
    snapshot = w.HANDLE(kernel.CreateToolhelp32Snapshot(2, 0))
    if snapshot.value in (None, c.c_void_p(-1).value):
        raise CaptureError('无法确认游戏进程。')
    try:
        entry = Process(size=c.sizeof(Process))
        launchers, games = set(), {}
        ok = kernel.Process32FirstW(snapshot, c.byref(entry))
        while ok:
            name = entry.name.lower()
            if name == 'wegame.exe':
                launchers.add(entry.pid)
            if name == 'fengyun.exe':
                games[entry.pid] = entry.parent
            ok = kernel.Process32NextW(snapshot, c.byref(entry))
        return {pid for pid, parent in games.items() if parent in launchers}
    finally:
        kernel.CloseHandle(snapshot)


@contextmanager
def windows():
    if sys.platform != 'win32':
        raise CaptureError('WeGame 采集需在 Windows 本机运行点将台。')
    user = c.WinDLL('user32')
    user.SetThreadDpiAwarenessContext.restype = w.HANDLE
    old = user.SetThreadDpiAwarenessContext(c.c_void_p(-4))
    if not old:
        raise CaptureError('无法确认 Windows 显示缩放。')
    try:
        yield Window(user)
    finally:
        user.SetThreadDpiAwarenessContext(c.c_void_p(old))


def valid_size(width, height):
    return 960 <= width <= 4096 and abs(width * 9 / 16 - height) <= 1


class Window:
    def __init__(self, user):
        self.u = user
        self.dwm = c.WinDLL('dwmapi')
        games = game_processes()
        matches = []
        h = 0
        while True:
            h = user.FindWindowExW(0, h, CLASS, TITLE)
            if not h:
                break
            pid = self.pid(h)
            if pid in games:
                matches.append((h, pid))
        if len(matches) != 1:
            raise CaptureError('请只打开一个由 WeGame 启动的《新三国：荣耀再起》游戏窗口。')
        self.h, self.process = matches[0]
        self.size = None

    def pid(self, h):
        pid = w.DWORD()
        self.u.GetWindowThreadProcessId(h, c.byref(pid))
        return pid.value

    def hidden(self, h):
        cloak = w.DWORD()
        if self.dwm.DwmGetWindowAttribute(h, 14, c.byref(cloak), 4):
            raise CaptureError('无法确认窗口可见状态。')
        return bool(cloak.value)

    def bounds(self, visible=True):
        u, h = self.u, self.h
        name, kind = c.create_unicode_buffer(256), c.create_unicode_buffer(256)
        u.GetWindowTextW(h, name, len(name))
        u.GetClassNameW(h, kind, len(kind))
        if (name.value != TITLE or kind.value != CLASS or self.pid(h) != self.process
                or u.GetAncestor(h, 2) != h or u.GetWindow(h, 4)):
            raise CaptureError('游戏窗口已关闭或更换，请重新开始。')
        affinity = w.DWORD()
        if not u.GetWindowDisplayAffinity(h, c.byref(affinity)) or affinity.value:
            raise CaptureError('窗口受保护或无法确认截图权限，已停止。')
        if u.IsIconic(h) or not u.IsWindowVisible(h) or self.hidden(h):
            raise NotVisible('请还原游戏窗口并切到前台。')
        rect, pos = w.RECT(), w.POINT()
        if not u.GetClientRect(h, c.byref(rect)) or not u.ClientToScreen(h, c.byref(pos)):
            raise CaptureError('无法定位游戏客户区。')
        width, height = rect.right, rect.bottom
        if not valid_size(width, height):
            raise CaptureError('请使用 16:9 游戏窗口，建议 1600×900 或 1920×1080。')
        if self.size and self.size != (width, height):
            raise CaptureError('游戏分辨率已改变，请重新开始。')
        self.size = width, height
        x, y = pos.x, pos.y
        if not visible:
            return x, y, width, height
        if u.GetForegroundWindow() != h:
            raise NotVisible('请将游戏切到前台，保持战报可见。')
        # Reject even mouse-transparent overlays. Sample points alone miss small popups.
        above = h
        for _ in range(2048):
            above = u.GetWindow(above, 3)  # GW_HWNDPREV
            if not above:
                break
            if u.IsIconic(above) or not u.IsWindowVisible(above):
                continue
            b = w.RECT()
            if not u.GetWindowRect(above, c.byref(b)):
                raise NotVisible('窗口正在切换。')
            if (b.left < x + width and b.right > x and b.top < y + height
                    and b.bottom > y and not self.hidden(above)):
                raise NotVisible('游戏区域被遮挡，请移开其他窗口和浮层。')
        else:
            raise NotVisible('无法确认窗口层级。')
        for i in (x, x + width // 2, x + width - 1):
            for j in (y, y + height // 2, y + height - 1):
                point = w.POINT(i, j)
                if not u.MonitorFromPoint(point, 0) or u.WindowFromPoint(point) != h:
                    raise NotVisible('请让完整游戏窗口显示在屏幕内，且无遮挡。')
        return x, y, width, height

    def gesture(self, coords, cancel, duration=0):
        """Use only the verified HWND, never global clicks or keyboard events."""
        u, h = self.u, self.h
        start = self.bounds()
        x0, y0, width, height = start
        if len(coords) not in (2,4) or bool(duration) != (len(coords)==4):
            raise CaptureError('无效的战报操作。')
        def send(message, flags, x, y):
            check_cancel(cancel)
            point = w.POINT(x0+x, y0+y)
            if (not 0 <= x < width or not 0 <= y < height or self.bounds()!=start
                    or u.WindowFromPoint(point)!=h or u.GetForegroundWindow()!=h):
                raise CaptureError('操作目标已变化，已停止。')
            if not u.SendMessageTimeoutW(h,message,flags,(y<<16)|x,0x22,400,None):
                raise CaptureError('Windows 未允许游戏窗口响应操作，已停止。')
        x,y = coords[:2]
        send(0x200,0,x,y)  # WM_MOUSEMOVE
        send(0x201,1,x,y)  # WM_LBUTTONDOWN
        try:
            if duration:
                end_x,end_y = coords[2:]
                steps=max(4, duration//25)
                for i in range(1,steps+1):
                    cancel.wait(duration/steps/1000)
                    x=round(coords[0]+(end_x-coords[0])*i/steps)
                    y=round(coords[1]+(end_y-coords[1])*i/steps)
                    send(0x200,1,x,y)
            else:
                cancel.wait(.065)
            send(0x202,0,x,y)  # WM_LBUTTONUP
        except Exception:
            # Cancel the window's active mouse operation without completing a click.
            if self.pid(h)==self.process:
                u.SendMessageTimeoutW(h,0x1f,0,0,0x22,200,None)  # WM_CANCELMODE
            raise

    def frame(self):
        box = self.bounds()
        image = blit(self.u, *box)
        if box != self.bounds():
            raise CaptureError('截图时窗口移动，请保持窗口不动。')
        return image


def blit(user, x, y, width, height):
    # Allocate only the checked client rectangle. No PrintWindow or desktop fallback.
    g = c.WinDLL('gdi32')
    for fn in (user.GetDC, g.CreateCompatibleDC, g.CreateCompatibleBitmap, g.SelectObject):
        fn.restype = w.HANDLE
    dc = w.HANDLE(user.GetDC(0))
    mem = bitmap = old = None
    error = CaptureError('无法读取游戏可见区域，已停止。')
    try:
        if not dc:
            raise error
        mem = w.HANDLE(g.CreateCompatibleDC(dc))
        bitmap = w.HANDLE(g.CreateCompatibleBitmap(dc, width, height))
        if not mem or not bitmap:
            raise error
        old = w.HANDLE(g.SelectObject(mem, bitmap))
        if not old or not g.BitBlt(mem, 0, 0, width, height, dc, x, y, 0x00CC0020):
            raise error
        g.SelectObject(mem, old)
        old = None
        header = struct.pack('<IiiHHIIiiII', 40, width, -height, 1, 32, 0, 0, 0, 0, 0, 0)
        pixels = c.create_string_buffer(width * height * 4)
        if g.GetDIBits(mem, bitmap, 0, height, pixels, header, 0) != height:
            raise error
        return Image.frombytes('RGB', (width, height), pixels.raw, 'raw', 'BGRX')
    finally:
        if old:
            g.SelectObject(mem, old)
        if bitmap:
            g.DeleteObject(bitmap)
        if mem:
            g.DeleteDC(mem)
        if dc:
            user.ReleaseDC(0, dc)
