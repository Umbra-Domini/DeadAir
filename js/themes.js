// Loaded in <head> so the saved theme paints with no flash.
window.THEMES = [
  {
    id: 'terminal', name: 'Terminal', scheme: 'dark', v: {
      'bg-primary': '#002B36', 'bg-secondary': '#073642', 'bg-surface': '#001a21',
      'border-color': '#0a4f5c', 'border-muted': '#586e75',
      'text-primary': '#5FFFBF', 'text-muted': '#3a7a7a', 'text-light': '#93A1A1',
      'success': '#27c93f', 'warning': '#ffbd2e', 'error': '#ff5f56', 'on-accent': '#002B36', 'on-error': '#002B36'
    }
  },
  {
    id: 'graphite', name: 'Graphite', scheme: 'dark', v: {
      'bg-primary': '#121417', 'bg-secondary': '#1b1f24', 'bg-surface': '#0c0e10',
      'border-color': '#2c343d', 'border-muted': '#55616d',
      'text-primary': '#7cc4ff', 'text-muted': '#5d6a76', 'text-light': '#a9b4bf',
      'success': '#3ddc84', 'warning': '#ffbd2e', 'error': '#ff6b61', 'on-accent': '#0c0e10', 'on-error': '#0c0e10'
    }
  },
  {
    id: 'daylight', name: 'Daylight', scheme: 'light', v: {
      'bg-primary': '#F6F3EA', 'bg-secondary': '#ECE8DC', 'bg-surface': '#FFFFFF',
      'border-color': '#CFC8B6', 'border-muted': '#8C8571',
      'text-primary': '#0B6B57', 'text-muted': '#9a937f', 'text-light': '#4A4F57',
      'success': '#146c2e', 'warning': '#8a5a00', 'error': '#b3261e', 'on-accent': '#FFFFFF', 'on-error': '#FFFFFF'
    }
  },
  {
    id: 'moss', name: 'Moss', scheme: 'dark', v: {
      'bg-primary': '#0f1410', 'bg-secondary': '#1c261d', 'bg-surface': '#0a0e0b',
      'border-color': '#2a372c', 'border-muted': '#526655',
      'text-primary': '#7ec488', 'text-muted': '#4c634f', 'text-light': '#b6c4b5',
      'success': '#84cf8e', 'warning': '#d9b86c', 'error': '#d97a7a', 'on-accent': '#0d140e', 'on-error': '#0d140e'
    }
  },
  {
    id: 'slate', name: 'Slate', scheme: 'dark', v: {
      'bg-primary': '#14161a', 'bg-secondary': '#20242b', 'bg-surface': '#0e1013',
      'border-color': '#2f3540', 'border-muted': '#586273',
      'text-primary': '#8fa8c8', 'text-muted': '#556073', 'text-light': '#c2c8d4',
      'success': '#7eb89a', 'warning': '#c9a67a', 'error': '#c98282', 'on-accent': '#111418', 'on-error': '#111418'
    }
  }
];

window.curTheme = 'terminal';

window.applyTheme = function (id) {
  var t = window.THEMES.filter(function (x) { return x.id === id; })[0] || window.THEMES[0];
  var r = document.documentElement;
  for (var k in t.v) r.style.setProperty('--' + k, t.v[k]);
  r.style.colorScheme = t.scheme;
  var old = document.querySelector('meta[name=theme-color]');
  var m = document.createElement('meta');
  m.name = 'theme-color';
  m.content = t.v['bg-surface'];
  if (old) old.replaceWith(m); else document.head.appendChild(m);
  r.style.background = t.v['bg-surface'];
  if (document.body) document.body.style.background = t.v['bg-surface'];
  window.curTheme = t.id;
  try { localStorage.setItem('mc_theme', t.id); } catch (e) {}
};

(function () {
  var id = 'terminal';
  try { id = localStorage.getItem('mc_theme') || id; } catch (e) {}
  window.applyTheme(id);
})();
