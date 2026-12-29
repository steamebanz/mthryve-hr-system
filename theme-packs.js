/**
 * ThryveOne Theme Packs — full visual identities (visual layer only)
 * Instant switch · preview · localStorage persistence
 */
(function () {
  'use strict';
  if (window.__mtThemePacks) return;
  window.__mtThemePacks = true;

  const PACKS = {
    'deep-forest': {
      label: '🌲 Deep Forest',
      vars: {
        '--ink': '#0c1a12', '--mute': '#5c6b63', '--page': '#f4f7f5', '--card': '#ffffff',
        '--line': '#c8d9ce', '--acc': '#1a5f2a', '--acc2': '#c9a227', '--onacc': '#ffffff',
        '--side': '#0a2814', '--side2': '#143d22', '--header': '#ffffff', '--danger': '#b91c1c',
        '--success': '#059669', '--warning': '#d97706', '--radius': '16px'
      },
      decor: 'none'
    },
    robot: {
      label: '🤖 Robot',
      vars: {
        '--ink': '#e2e8f0', '--mute': '#94a3b8', '--page': '#0f172a', '--card': '#1e293b',
        '--line': '#334155', '--acc': '#22d3ee', '--acc2': '#3b82f6', '--onacc': '#0f172a',
        '--side': '#020617', '--side2': '#0f172a', '--header': '#1e293b', '--danger': '#f87171',
        '--success': '#34d399', '--warning': '#fbbf24', '--radius': '12px'
      },
      decor: 'grid'
    },
    flower: {
      label: '🌸 Flower',
      vars: {
        '--ink': '#4a1942', '--mute': '#9d6b8a', '--page': '#fdf6f9', '--card': '#ffffff',
        '--line': '#f0d4e4', '--acc': '#d4537e', '--acc2': '#e8a0bf', '--onacc': '#ffffff',
        '--side': '#5c2a4a', '--side2': '#7a3d62', '--header': '#fff8fb', '--danger': '#c0265a',
        '--success': '#6b9b7a', '--warning': '#d4a017', '--radius': '20px'
      },
      decor: 'flower'
    },
    dog: {
      label: '🐶 Dog',
      vars: {
        '--ink': '#3d2914', '--mute': '#8b7355', '--page': '#faf6f1', '--card': '#ffffff',
        '--line': '#e8dcc8', '--acc': '#b45309', '--acc2': '#d97706', '--onacc': '#ffffff',
        '--side': '#3d2b1f', '--side2': '#5c4033', '--header': '#fffbf5', '--danger': '#b91c1c',
        '--success': '#65a30d', '--warning': '#ca8a04', '--radius': '16px'
      },
      decor: 'paw'
    },
    elements: {
      label: '🧩 Elements',
      vars: {
        '--ink': '#1e1b4b', '--mute': '#6b7280', '--page': '#f8fafc', '--card': '#ffffff',
        '--line': '#e2e8f0', '--acc': '#0d9488', '--acc2': '#ea580c', '--onacc': '#ffffff',
        '--side': '#134e4a', '--side2': '#1e3a5f', '--header': '#ffffff', '--danger': '#dc2626',
        '--success': '#16a34a', '--warning': '#eab308', '--radius': '14px'
      },
      decor: 'elements'
    },
    dolphin: {
      label: '🐬 Dolphin',
      vars: {
        '--ink': '#0c4a6e', '--mute': '#64748b', '--page': '#f0f9ff', '--card': '#ffffff',
        '--line': '#bae6fd', '--acc': '#0284c7', '--acc2': '#14b8a6', '--onacc': '#ffffff',
        '--side': '#0c4a6e', '--side2': '#155e75', '--header': '#f0f9ff', '--danger': '#e11d48',
        '--success': '#0d9488', '--warning': '#f59e0b', '--radius': '18px'
      },
      decor: 'wave'
    },
    shapes: {
      label: '🔷 Shapes',
      vars: {
        '--ink': '#1e293b', '--mute': '#64748b', '--page': '#f1f5f9', '--card': '#ffffff',
        '--line': '#cbd5e1', '--acc': '#6366f1', '--acc2': '#a855f7', '--onacc': '#ffffff',
        '--side': '#312e81', '--side2': '#4338ca', '--header': '#ffffff', '--danger': '#ef4444',
        '--success': '#22c55e', '--warning': '#f59e0b', '--radius': '8px'
      },
      decor: 'geo'
    },
    cat: {
      label: '🐱 Cat',
      vars: {
        '--ink': '#44403c', '--mute': '#a8a29e', '--page': '#fafaf9', '--card': '#ffffff',
        '--line': '#e7e5e4', '--acc': '#a8a29e', '--acc2': '#f97316', '--onacc': '#1c1917',
        '--side': '#292524', '--side2': '#44403c', '--header': '#fafaf9', '--danger': '#e11d48',
        '--success': '#84cc16', '--warning': '#eab308', '--radius': '16px'
      },
      decor: 'cat'
    },
    sweets: {
      label: '🍬 Sweets',
      vars: {
        '--ink': '#4c1d95', '--mute': '#a78bfa', '--page': '#faf5ff', '--card': '#ffffff',
        '--line': '#e9d5ff', '--acc': '#c026d3', '--acc2': '#f472b6', '--onacc': '#ffffff',
        '--side': '#581c87', '--side2': '#7e22ce', '--header': '#fdf4ff', '--danger': '#e11d48',
        '--success': '#34d399', '--warning': '#fbbf24', '--radius': '22px'
      },
      decor: 'candy'
    },
    cupcake: {
      label: '🧁 Cupcake',
      vars: {
        '--ink': '#5b21b6', '--mute': '#a78bfa', '--page': '#fff7ed', '--card': '#ffffff',
        '--line': '#fed7aa', '--acc': '#db2777', '--acc2': '#f9a8d4', '--onacc': '#ffffff',
        '--side': '#9d174d', '--side2': '#be185d', '--header': '#fffbeb', '--danger': '#dc2626',
        '--success': '#86efac', '--warning': '#fcd34d', '--radius': '24px'
      },
      decor: 'cupcake'
    },
    burger: {
      label: '🍔 Burger',
      vars: {
        '--ink': '#451a03', '--mute': '#92400e', '--page': '#fffbeb', '--card': '#ffffff',
        '--line': '#fde68a', '--acc': '#b45309', '--acc2': '#16a34a', '--onacc': '#ffffff',
        '--side': '#78350f', '--side2': '#92400e', '--header': '#fffbeb', '--danger': '#dc2626',
        '--success': '#15803d', '--warning': '#ea580c', '--radius': '14px'
      },
      decor: 'burger'
    },
    fries: {
      label: '🍟 Fries',
      vars: {
        '--ink': '#7c2d12', '--mute': '#c2410c', '--page': '#fff7ed', '--card': '#ffffff',
        '--line': '#fdba74', '--acc': '#eab308', '--acc2': '#ef4444', '--onacc': '#422006',
        '--side': '#9a3412', '--side2': '#c2410c', '--header': '#fff7ed', '--danger': '#b91c1c',
        '--success': '#65a30d', '--warning': '#f59e0b', '--radius': '12px'
      },
      decor: 'fries'
    },
    chocolate: {
      label: '🍫 Chocolate',
      vars: {
        '--ink': '#3f2a1e', '--mute': '#8b6914', '--page': '#faf5f0', '--card': '#fffef9',
        '--line': '#e8d5c4', '--acc': '#6b3e26', '--acc2': '#c4a574', '--onacc': '#ffffff',
        '--side': '#3f2a1e', '--side2': '#5c4033', '--header': '#faf5f0', '--danger': '#9f1239',
        '--success': '#4d7c0f', '--warning': '#b45309', '--radius': '14px'
      },
      decor: 'none'
    },
    stars: {
      label: '⭐ Stars',
      vars: {
        '--ink': '#f8fafc', '--mute': '#94a3b8', '--page': '#0b1026', '--card': '#151b33',
        '--line': '#2a3356', '--acc': '#fbbf24', '--acc2': '#818cf8', '--onacc': '#0b1026',
        '--side': '#070b1a', '--side2': '#111827', '--header': '#151b33', '--danger': '#fb7185',
        '--success': '#34d399', '--warning': '#fbbf24', '--radius': '12px'
      },
      decor: 'stars'
    },
    marvel: {
      label: '🦸 Marvel',
      vars: {
        '--ink': '#0f172a', '--mute': '#64748b', '--page': '#f8fafc', '--card': '#ffffff',
        '--line': '#e2e8f0', '--acc': '#dc2626', '--acc2': '#2563eb', '--onacc': '#ffffff',
        '--side': '#1e1b4b', '--side2': '#7f1d1d', '--header': '#ffffff', '--danger': '#dc2626',
        '--success': '#16a34a', '--warning': '#eab308', '--radius': '6px'
      },
      decor: 'comic'
    },
    /* keep older packs mapped */
    ocean: null,
    royal: null,
    sunset: null,
    midnight: null
  };
  // aliases
  PACKS.ocean = Object.assign({}, PACKS.dolphin, { label: '🌊 Ocean' });
  PACKS.royal = Object.assign({}, PACKS.shapes, { label: '🟣 Royal' });
  PACKS.sunset = Object.assign({}, PACKS.fries, { label: '🌅 Sunset' });
  PACKS.midnight = Object.assign({}, PACKS.stars, { label: '⚫ Midnight' });

  const PACK_LIST = [
    'deep-forest', 'robot', 'flower', 'dog', 'elements', 'dolphin', 'shapes', 'cat',
    'sweets', 'cupcake', 'burger', 'fries', 'chocolate', 'stars', 'marvel'
  ];

  function injectDecorCSS() {
    if (document.getElementById('mt-pack-decor-css')) return;
    const st = document.createElement('style');
    st.id = 'mt-pack-decor-css';
    st.textContent = `
      html[data-pack] body { background: var(--page) !important; color: var(--ink); }
      html[data-pack] .bg-white, html[data-pack] [class*="rounded-2xl"].bg-white {
        background: var(--card) !important; border-color: var(--line) !important; color: var(--ink);
      }
      html[data-pack] aside {
        background: linear-gradient(180deg, var(--side), var(--side2)) !important;
      }
      html[data-pack] .bg-emerald-800, html[data-pack] .bg-thryve-500, html[data-pack] .bg-thryve-600,
      html[data-pack] button.bg-emerald-800, html[data-pack] .bg-slate-800 {
        background: var(--acc) !important; color: var(--onacc) !important;
      }
      html[data-pack] .text-emerald-700, html[data-pack] .text-emerald-600, html[data-pack] .text-thryve-600 {
        color: var(--acc) !important;
      }
      html[data-pack] input, html[data-pack] select, html[data-pack] textarea {
        border-color: var(--line) !important; background: var(--card) !important; color: var(--ink) !important;
        border-radius: calc(var(--radius) - 4px) !important;
      }
      html[data-pack] .rounded-2xl, html[data-pack] .rounded-xl {
        border-radius: var(--radius) !important;
      }
      /* Decorative overlays */
      html[data-pack="stars"] body::before,
      html[data-pack="marvel"] body::before {
        content: ''; pointer-events: none; position: fixed; inset: 0; z-index: 0;
        background-image: radial-gradient(1.5px 1.5px at 20px 30px, rgba(255,255,255,0.35), transparent),
          radial-gradient(1px 1px at 80px 120px, rgba(255,255,255,0.25), transparent),
          radial-gradient(1.5px 1.5px at 200px 80px, rgba(255,255,255,0.3), transparent);
        background-size: 200px 200px; opacity: 0.5;
      }
      html[data-pack="flower"] aside::after {
        content: '✿'; position: absolute; bottom: 12px; right: 12px; font-size: 28px; opacity: 0.25; pointer-events: none;
      }
      html[data-pack="dog"] aside::after { content: '🐾'; position: absolute; bottom: 12px; right: 10px; font-size: 22px; opacity: 0.3; pointer-events: none; }
      html[data-pack="cat"] aside::after { content: 'ฅ'; position: absolute; bottom: 12px; right: 12px; font-size: 20px; opacity: 0.35; pointer-events: none; }
      html[data-pack="dolphin"] aside::after { content: '～'; position: absolute; bottom: 8px; left: 12px; right: 12px; text-align: center; font-size: 18px; opacity: 0.2; letter-spacing: 6px; pointer-events: none; }
      html[data-pack="marvel"] .nav-item.bg-thryve-500, html[data-pack="marvel"] .nav-item.bg-emerald-800 {
        box-shadow: 3px 3px 0 rgba(0,0,0,0.25) !important; border: 2px solid #000 !important;
      }
      html[data-pack="shapes"] .rounded-2xl { clip-path: none; border-radius: 8px !important; }
      html[data-pack="robot"] body { font-variant-numeric: tabular-nums; }
      #mtPackPreview {
        border: 1px solid var(--line, #e2e8f0); border-radius: 12px; overflow: hidden; margin-top: 10px;
      }
      #mtPackPreview .pv-side { width: 56px; min-height: 88px; background: var(--side); }
      #mtPackPreview .pv-main { flex: 1; background: var(--page); padding: 8px; }
      #mtPackPreview .pv-card { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 6px; font-size: 10px; color: var(--ink); }
      #mtPackPreview .pv-btn { background: var(--acc); color: var(--onacc); border-radius: 6px; padding: 4px 8px; font-size: 9px; font-weight: 700; display: inline-block; margin-top: 4px; }
    `;
    document.head.appendChild(st);
  }

  function applyPack(id, { persist = true } = {}) {
    const pack = PACKS[id];
    if (!pack || !pack.vars) return;
    const root = document.documentElement;
    root.setAttribute('data-pack', id);
    Object.entries(pack.vars).forEach(([k, v]) => root.style.setProperty(k, v));
    // also set data-pal for compatibility with older CSS
    if (id === 'deep-forest') root.setAttribute('data-pal', 'premium');
    else if (id === 'robot' || id === 'stars' || id === 'midnight') root.setAttribute('data-pal', 'dark-premium');
    else root.setAttribute('data-pal', 'premium');
    if (persist) {
      localStorage.setItem('mt_theme_pack', id);
      localStorage.setItem('mt_pal', root.getAttribute('data-pal'));
    }
    updatePreview(id);
    document.dispatchEvent(new CustomEvent('thryve-theme-pack', { detail: { id } }));
  }

  function updatePreview(id) {
    const box = document.getElementById('mtPackPreview');
    if (!box) return;
    const pack = PACKS[id] || PACKS['deep-forest'];
    // preview uses same vars already on root if applied; for pre-apply we paint inline
    const v = pack.vars;
    box.style.setProperty('--ink', v['--ink']);
    box.style.setProperty('--page', v['--page']);
    box.style.setProperty('--card', v['--card']);
    box.style.setProperty('--line', v['--line']);
    box.style.setProperty('--acc', v['--acc']);
    box.style.setProperty('--onacc', v['--onacc']);
    box.style.setProperty('--side', v['--side']);
    const label = document.getElementById('mtPackPreviewLabel');
    if (label) label.textContent = pack.label;
  }

  function enhanceSettingsPackUI() {
    const sel = document.getElementById('setThemePack');
    if (!sel) return;
    const current = localStorage.getItem('mt_theme_pack') || 'deep-forest';
    sel.innerHTML = PACK_LIST.map((id) => {
      const p = PACKS[id];
      return `<option value="${id}" ${id === current ? 'selected' : ''}>${p.label}</option>`;
    }).join('');

    // Preview + Apply block
    let wrap = document.getElementById('mtPackPreviewWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'mtPackPreviewWrap';
      wrap.className = 'mt-3';
      wrap.innerHTML = `
        <div class="text-[10px] font-bold text-slate-500 mb-1">Preview · <span id="mtPackPreviewLabel"></span></div>
        <div id="mtPackPreview" class="flex">
          <div class="pv-side"></div>
          <div class="pv-main">
            <div class="pv-card">
              <div style="font-weight:700;margin-bottom:4px">Mini dashboard</div>
              <div style="opacity:0.7">Sample card · status · nav</div>
              <span class="pv-btn">Primary Button</span>
            </div>
          </div>
        </div>
        <button type="button" id="mtApplyPackBtn" class="mt-2 w-full py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Apply Theme</button>
      `;
      sel.parentNode.appendChild(wrap);
    }

    let pending = current;
    sel.onchange = () => {
      pending = sel.value;
      updatePreview(pending);
    };
    document.getElementById('mtApplyPackBtn')?.addEventListener('click', () => {
      applyPack(pending, { persist: true });
    });
    updatePreview(current);

    // also map old setPack handler
    sel.onchange = () => {
      pending = sel.value;
      updatePreview(pending);
    };
  }

  function boot() {
    injectDecorCSS();
    applyPack('deep-forest', { persist: false });

    // Re-enhance when settings opens
    const prev = window.switchTab;
    if (!window.__mtPackHooked) {
      window.__mtPackHooked = true;
      window.switchTab = function (id) {
        if (typeof prev === 'function') prev(id);
        if (id === 'settings') setTimeout(enhanceSettingsPackUI, 200);
      };
    }
    window.applyThemePack = applyPack;
    window.MT_THEME_PACKS = PACKS;
    window.MT_THEME_PACK_LIST = PACK_LIST;
    console.log('[ThryveOne] Theme packs loaded:', PACK_LIST.length);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
