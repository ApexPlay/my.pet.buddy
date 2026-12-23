// Desktop pet shell: a transparent, always-on-top strip along the bottom of the screen.
const { app, BrowserWindow, Menu, ipcMain, screen } = require('electron');
const path = require('path');

const HEIGHT = 240;
let win;

if (!app.requestSingleInstanceLock()) app.quit();

function create() {
  const wa = screen.getPrimaryDisplay().workArea;      // above the taskbar, so the pet stands on it
  win = new BrowserWindow({
    x: wa.x, y: wa.y + wa.height - HEIGHT, width: wa.width, height: HEIGHT,
    transparent: true, frame: false, resizable: false, movable: false, hasShadow: false,
    alwaysOnTop: true, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.setIgnoreMouseEvents(true, { forward: true });    // click through to the desktop
  win.loadFile(path.join(__dirname, '..', 'index.html'));
}

ipcMain.on('ignore', (_e, v) => win && win.setIgnoreMouseEvents(v, v ? { forward: true } : undefined));

ipcMain.on('menu', (_e, s) => {
  const act = a => () => win.webContents.send('action', a);
  Menu.buildFromTemplate([
    { label: `${s.name}: hunger ${s.hunger}%, happy ${s.happy}%, energy ${s.energy}%`, enabled: false },
    { type: 'separator' },
    { label: 'Feed', click: act('feed') },
    { label: 'Throw ball', click: act('ball') },
    { label: 'Pet', click: act('pet') },
    { label: s.sleeping ? 'Wake up' : 'Sleep', click: act('sleep') },
    { type: 'separator' },
    { label: 'Adopt a different pet', click: act('change') },
    { label: 'Quit', click: () => app.quit() },
  ]).popup({ window: win });
});

app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
