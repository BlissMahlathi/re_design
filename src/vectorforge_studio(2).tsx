import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  MousePointer2, Spline, Square, Circle, Hexagon, Type, Code2, Play, Plus,
  ZoomIn, ZoomOut, Copy, Check, Trash2, Sparkles, X, ArrowRight, Eye, Layers
} from 'lucide-react';

// --- Compact Color Science & Geometry Helpers ---
const uid = () => 'id_' + Math.random().toString(36).slice(2, 8);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const r1 = (n) => Math.round(n * 10) / 10;

const hexToRgb = (hex) => {
  const h = (hex || '#0EA5E9').replace('#', '').padEnd(6, '0');
  const n = parseInt(h, 16) || 0;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const rgbToHex = (r, g, b) =>
  '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();

const rgbToHsv = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? ((b - r) / d + 2) : ((r - g) / d + 4);
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round((max ? d / max : 0) * 100), v: Math.round(max * 100) };
};

const hsvToRgb = (h, s, v) => {
  h = ((h % 360) + 360) % 360; s /= 100; v /= 100;
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [rp, gp, bp] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: Math.round((rp + m) * 255), g: Math.round((gp + m) * 255), b: Math.round((bp + m) * 255) };
};

const getColorReadout = (hex) => {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, v } = rgbToHsv(r, g, b);
  const l = Math.round(((2 - s / 100) * v) / 2);
  const toLinear = (channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b);
  const lRoot = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const mRoot = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const sRoot = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const okl = 0.2104542553 * lRoot + 0.793617785 * mRoot - 0.0040720468 * sRoot;
  const a = 1.9779984951 * lRoot - 2.428592205 * mRoot + 0.4505937099 * sRoot;
  const bAxis = 0.0259040371 * lRoot + 0.7827717662 * mRoot - 0.808675766 * sRoot;
  const chroma = Math.hypot(a, bAxis);
  const hue = (Math.atan2(bAxis, a) * 180 / Math.PI + 360) % 360;
  return {
    rgb: `${r}, ${g}, ${b}`,
    hsl: `${h}°, ${s}%, ${l}%`,
    oklch: `${Math.round(okl * 100)}% ${chroma.toFixed(3)} ${Math.round(hue)}°`
  };
};

const getWcagRatio = (hex1, hex2) => {
  const lum = (hex) => {
    const { r, g, b } = hexToRgb(hex);
    const a = [r, g, b].map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  };
  const l1 = lum(hex1), l2 = lum(hex2);
  return ((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2);
};

// Convert any primitive into editable Bezier polygon nodes
const toVectorNodes = (s) => {
  if (s.type === 'vector' && s.nodes?.length) return s.nodes;
  const { x, y, width: w, height: h } = s;
  if (s.type === 'ellipse') {
    const cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2, k = 0.552;
    return [
      { x: cx, y: cy - ry, cx: cx + rx * k, cy: cy - ry },
      { x: cx + rx, y: cy, cx: cx + rx, cy: cy + ry * k },
      { x: cx, y: cy + ry, cx: cx - rx * k, cy: cy + ry },
      { x: cx - rx, y: cy, cx: cx - rx, cy: cy - ry * k }
    ];
  }
  const pts = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h }
  ];
  return pts.map((p, i) => {
    const next = pts[(i + 1) % pts.length];
    return { x: p.x, y: p.y, cx: (p.x + next.x) / 2, cy: (p.y + next.y) / 2 };
  });
};

const buildQuadraticPath = (nodes = []) => {
  if (!nodes.length) return '';
  let d = `M ${r1(nodes[0].x)} ${r1(nodes[0].y)}`;
  for (let i = 0; i < nodes.length; i++) {
    const curr = nodes[i], next = nodes[(i + 1) % nodes.length];
    d += ` Q ${r1(curr.cx)} ${r1(curr.cy)}, ${r1(next.x)} ${r1(next.y)}`;
  }
  return d + ' Z';
};

// --- Initial Multi-Screen Prototype Data ---
const INIT_SCREENS = [
  { id: 'scr_1', name: 'Home Landing', x: 60, y: 60, width: 620, height: 440, bg: '#FFFFFF' },
  { id: 'scr_2', name: 'Pricing & Pro', x: 760, y: 60, width: 620, height: 440, bg: '#FFFFFF' }
];

const INIT_ITEMS = [
  { id: 'it_1', screenId: 'scr_1', type: 'vector', name: 'Organic Accent', x: 340, y: 20, width: 250, height: 220, fillType: 'linear', fill: '#38BDF8', fill2: '#818CF8', opacity: 0.25, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 16, fontWeight: '600', textAlign: 'left', text: '', linkTo: '', transition: 'Instant', nodes: [{ x: 380, y: 30, cx: 520, cy: 10 }, { x: 580, y: 120, cx: 600, cy: 230 }, { x: 420, y: 220, cx: 320, cy: 140 }] },
  { id: 'it_2', screenId: 'scr_1', type: 'text', name: 'Hero Title', x: 44, y: 76, width: 380, height: 96, fillType: 'solid', fill: '#0F172A', fill2: '#3B82F6', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 36, fontWeight: '800', textAlign: 'left', text: 'Design vectors & apps.\nExport live code.', linkTo: '', transition: 'Instant' },
  { id: 'it_3', screenId: 'scr_1', type: 'text', name: 'Hero Subtitle', x: 44, y: 184, width: 350, height: 48, fillType: 'solid', fill: '#475569', fill2: '#3B82F6', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 15, fontWeight: '400', textAlign: 'left', text: 'Bend shapes, link screens, and copy clean React, HTML & SVG.', linkTo: '', transition: 'Instant' },
  { id: 'it_4', screenId: 'scr_1', type: 'rect', name: 'CTA Button', x: 44, y: 256, width: 176, height: 46, fillType: 'linear', fill: '#0EA5E9', fill2: '#4F46E5', opacity: 1, rx: 12, shadow: true, glass: false, fontFamily: 'Inter', fontSize: 15, fontWeight: '600', textAlign: 'center', text: '', linkTo: 'scr_2', transition: 'Slide' },
  { id: 'it_5', screenId: 'scr_1', type: 'text', name: 'CTA Label', x: 64, y: 268, width: 136, height: 24, fillType: 'solid', fill: '#FFFFFF', fill2: '#FFFFFF', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 14, fontWeight: '600', textAlign: 'center', text: 'View Pricing →', linkTo: 'scr_2', transition: 'Slide' },
  { id: 'it_6', screenId: 'scr_1', type: 'rect', name: 'Glass Card', x: 356, y: 210, width: 224, height: 150, fillType: 'solid', fill: '#FFFFFF', fill2: '#E0F2FE', opacity: 0.72, rx: 18, shadow: true, glass: true, fontFamily: 'Inter', fontSize: 14, fontWeight: '600', textAlign: 'left', text: '', linkTo: '', transition: 'Instant' },
  { id: 'it_7', screenId: 'scr_2', type: 'rect', name: 'Back Button', x: 40, y: 32, width: 118, height: 36, fillType: 'solid', fill: '#F1F5F9', fill2: '#E2E8F0', opacity: 1, rx: 10, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 13, fontWeight: '600', textAlign: 'center', text: '', linkTo: 'scr_1', transition: 'Dissolve' },
  { id: 'it_8', screenId: 'scr_2', type: 'text', name: 'Back Label', x: 52, y: 40, width: 94, height: 20, fillType: 'solid', fill: '#334155', fill2: '#334155', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 13, fontWeight: '600', textAlign: 'center', text: '← Home', linkTo: 'scr_1', transition: 'Dissolve' },
  { id: 'it_9', screenId: 'scr_2', type: 'text', name: 'Pricing Title', x: 40, y: 96, width: 380, height: 44, fillType: 'solid', fill: '#0F172A', fill2: '#0EA5E9', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 30, fontWeight: '800', textAlign: 'left', text: 'Pro Studio Plan — $19/mo', linkTo: '', transition: 'Instant' }
];

export default function PrototypeStudio({ isActive, onReturn }) {
  const [screens, setScreens] = useState(INIT_SCREENS);
  const [activeScreenId, setActiveScreenId] = useState('scr_1');
  const [items, setItems] = useState(INIT_ITEMS);
  const [selectedId, setSelectedId] = useState('it_4');
  const [tool, setTool] = useState('select'); // select | bend | rect | ellipse | polygon | text
  const [zoom, setZoom] = useState(0.8);
  const [pan, setPan] = useState({ x: 20, y: 20 });
  const [spaceDown, setSpaceDown] = useState(false);

  // Inline Text Editing State
  const [editingTextId, setEditingTextId] = useState(null);
  const textInputRef = useRef(null);

  // Inspector & Drawers
  const [inspectorTab, setInspectorTab] = useState('design'); // design | prototype
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeTab, setCodeTab] = useState('react'); // react | html | svg
  const [copied, setCopied] = useState(false);
  const [presentOpen, setPresentOpen] = useState(false);
  const [presentScreenId, setPresentScreenId] = useState('scr_1');
  const [presentAnim, setPresentAnim] = useState('');

  // Alignment Guides & Drag State
  const [guides, setGuides] = useState([]);
  const [dragBadge, setDragBadge] = useState(null);
  const dragRef = useRef(null);
  const svBoxRef = useRef(null);

  const selectedItem = useMemo(() => items.find((i) => i.id === selectedId) || null, [items, selectedId]);
  const activeScreen = useMemo(() => screens.find((s) => s.id === activeScreenId) || screens[0], [screens, activeScreenId]);

  useEffect(() => {
    if (editingTextId && textInputRef.current) {
      textInputRef.current.focus();
      textInputRef.current.select();
    }
  }, [editingTextId]);

  // Keyboard Shortcuts
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || editingTextId) return;
      if (e.code === 'Space') { e.preventDefault(); setSpaceDown(true); }
      if (e.key === 'Escape') { setSelectedId(null); setPresentOpen(false); setTool('select'); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        setItems((prev) => prev.filter((i) => i.id !== selectedId));
        setSelectedId(null);
      }
      const map = { v: 'select', a: 'bend', r: 'rect', o: 'ellipse', p: 'polygon', t: 'text' };
      if (!e.metaKey && !e.ctrlKey && map[e.key.toLowerCase()]) setTool(map[e.key.toLowerCase()]);
    };
    const onKeyUp = (e) => { if (e.code === 'Space') setSpaceDown(false); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, [isActive, selectedId, editingTextId]);

  const updateItem = useCallback((id, patch) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const addScreen = (label, width, height) => {
    const maxRight = screens.reduce((m, s) => Math.max(m, s.x + s.width), 0);
    const ns = { id: uid(), name: label, x: maxRight + 80, y: 60, width, height, bg: '#FFFFFF' };
    setScreens((prev) => [...prev, ns]);
    setActiveScreenId(ns.id);
  };

  const removeActiveScreen = () => {
    if (screens.length <= 1) return;
    const activeIndex = screens.findIndex((screen) => screen.id === activeScreen.id);
    const nextScreens = screens.filter((screen) => screen.id !== activeScreen.id);
    const nextScreen = nextScreens[Math.max(0, activeIndex - 1)];
    setScreens(nextScreens);
    setItems((prev) => prev
      .filter((item) => item.screenId !== activeScreen.id)
      .map((item) => item.linkTo === activeScreen.id ? { ...item, linkTo: '' } : item));
    setSelectedId(null);
    setActiveScreenId(nextScreen.id);
  };

  const insertBlock = (kind) => {
    const scr = activeScreen;
    const cx = Math.round(scr.width / 2);
    if (kind === 'button') {
      const btn = { id: uid(), screenId: scr.id, type: 'rect', name: 'Primary Button', x: cx - 85, y: 180, width: 170, height: 44, fillType: 'linear', fill: '#0EA5E9', fill2: '#6366F1', opacity: 1, rx: 12, shadow: true, glass: false, fontFamily: 'Inter', fontSize: 14, fontWeight: '600', textAlign: 'center', text: '', linkTo: '', transition: 'Instant' };
      const lbl = { id: uid(), screenId: scr.id, type: 'text', name: 'Button Label', x: cx - 65, y: 192, width: 130, height: 22, fillType: 'solid', fill: '#FFFFFF', fill2: '#FFFFFF', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 14, fontWeight: '600', textAlign: 'center', text: 'Get Started →', linkTo: '', transition: 'Instant' };
      setItems((p) => [...p, btn, lbl]);
      setSelectedId(btn.id);
    } else if (kind === 'card') {
      const card = { id: uid(), screenId: scr.id, type: 'rect', name: 'Glass Feature Card', x: cx - 130, y: 120, width: 260, height: 170, fillType: 'solid', fill: '#FFFFFF', fill2: '#E0F2FE', opacity: 0.85, rx: 18, shadow: true, glass: true, fontFamily: 'Inter', fontSize: 16, fontWeight: '700', textAlign: 'left', text: '', linkTo: '', transition: 'Instant' };
      const title = { id: uid(), screenId: scr.id, type: 'text', name: 'Card Heading', x: cx - 108, y: 144, width: 216, height: 28, fillType: 'solid', fill: '#0F172A', fill2: '#0EA5E9', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 18, fontWeight: '700', textAlign: 'left', text: 'Interactive Card', linkTo: '', transition: 'Instant' };
      setItems((p) => [...p, card, title]);
      setSelectedId(card.id);
    } else if (kind === 'navbar') {
      const bar = { id: uid(), screenId: scr.id, type: 'rect', name: 'Top Navbar', x: 0, y: 0, width: scr.width, height: 58, fillType: 'solid', fill: '#F8FAFC', fill2: '#FFFFFF', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 14, fontWeight: '600', textAlign: 'left', text: '', linkTo: '', transition: 'Instant' };
      const brand = { id: uid(), screenId: scr.id, type: 'text', name: 'Brand Logo', x: 24, y: 17, width: 140, height: 24, fillType: 'solid', fill: '#0F172A', fill2: '#0EA5E9', opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 17, fontWeight: '800', textAlign: 'left', text: 'VectorForge', linkTo: '', transition: 'Instant' };
      setItems((p) => [...p, bar, brand]);
      setSelectedId(bar.id);
    }
  };

  // Canvas Pointer Handlers (Pan, Create Shape/Text, Drag, Resize, Bend Nodes)
  const handleCanvasPointerDown = (e) => {
    if (editingTextId) setEditingTextId(null);
    if (e.button === 1 || spaceDown) {
      dragRef.current = { kind: 'pan', startX: e.clientX - pan.x, startY: e.clientY - pan.y };
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const wx = (e.clientX - rect.left - pan.x) / zoom;
    const wy = (e.clientY - rect.top - pan.y) / zoom;

    const hitScreen = screens.find((s) => wx >= s.x && wx <= s.x + s.width && wy >= s.y && wy <= s.y + s.height);
    if (!hitScreen) { setSelectedId(null); return; }
    setActiveScreenId(hitScreen.id);

    const lx = r1(wx - hitScreen.x);
    const ly = r1(wy - hitScreen.y);

    // Working Text Creation: Immediately mounts auto-focused inline <textarea>
    if (tool === 'text') {
      const id = uid();
      const newText = {
        id, screenId: hitScreen.id, type: 'text', name: 'Text Layer',
        x: lx, y: ly, width: 220, height: 42, fillType: 'solid', fill: '#0F172A', fill2: '#0EA5E9',
        opacity: 1, rx: 0, shadow: false, glass: false, fontFamily: 'Inter', fontSize: 22,
        fontWeight: '700', textAlign: 'left', text: 'Type here...', linkTo: '', transition: 'Instant'
      };
      setItems((prev) => [...prev, newText]);
      setSelectedId(id);
      setEditingTextId(id);
      setTool('select');
      return;
    }

    if (['rect', 'ellipse', 'polygon'].includes(tool)) {
      const id = uid();
      const base = {
        id, screenId: hitScreen.id, type: tool === 'polygon' ? 'vector' : tool,
        name: tool === 'rect' ? 'Rectangle' : tool === 'ellipse' ? 'Ellipse' : 'Polygon',
        x: lx, y: ly, width: 10, height: 10, fillType: 'solid', fill: '#0EA5E9', fill2: '#6366F1',
        opacity: 1, rx: tool === 'rect' ? 8 : 0, shadow: false, glass: false,
        fontFamily: 'Inter', fontSize: 16, fontWeight: '600', textAlign: 'left', text: '',
        linkTo: '', transition: 'Instant',
        nodes: tool === 'polygon' ? [{ x: lx + 5, y: ly, cx: lx + 10, cy: ly + 5 }, { x: lx + 10, y: ly + 10, cx: lx, cy: ly + 10 }, { x: lx, y: ly + 10, cx: lx, cy: ly }] : undefined
      };
      setItems((prev) => [...prev, base]);
      setSelectedId(id);
      dragRef.current = { kind: 'create', id, screen: hitScreen, originX: lx, originY: ly, shapeType: tool };
      return;
    }

    setSelectedId(null);
  };

  useEffect(() => {
    if (!isActive) return;
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;

      if (d.kind === 'pan') {
        setPan({ x: e.clientX - d.startX, y: e.clientY - d.startY });
        return;
      }

      const dx = (e.clientX - d.startClientX) / zoom;
      const dy = (e.clientY - d.startClientY) / zoom;

      if (d.kind === 'create') {
        const w = Math.max(12, Math.abs((e.clientX - d.startClientX || 0) / zoom));
        const h = Math.max(12, Math.abs((e.clientY - d.startClientY || 0) / zoom));
        if (!d.startClientX) { d.startClientX = e.clientX; d.startClientY = e.clientY; return; }
        const nx = r1(e.clientX < d.startClientX ? d.originX - w : d.originX);
        const ny = r1(e.clientY < d.startClientY ? d.originY - h : d.originY);
        const patch = { x: nx, y: ny, width: r1(w), height: r1(h) };
        if (d.shapeType === 'polygon') {
          patch.nodes = [
            { x: nx + w / 2, y: ny, cx: nx + w, y2: ny + h / 2, cy: ny + h / 2 },
            { x: nx + w, y: ny + h, cx: nx + w / 2, cy: ny + h },
            { x: nx, y: ny + h, cx: nx, cy: ny + h / 2 }
          ];
        }
        updateItem(d.id, patch);
        setDragBadge({ screenId: d.screen.id, x: nx, y: ny + h + 8, text: `${Math.round(w)} × ${Math.round(h)}` });
        return;
      }

      if (d.kind === 'move') {
        let nx = r1(d.origX + dx);
        let ny = r1(d.origY + dy);
        const scr = screens.find((s) => s.id === d.screenId);
        const activeG = [];
        if (scr) {
          const cx = nx + d.origW / 2, cy = ny + d.origH / 2;
          if (Math.abs(cx - scr.width / 2) < 6) { nx = r1(scr.width / 2 - d.origW / 2); activeG.push({ screenId: scr.id, x1: scr.width / 2, y1: 0, x2: scr.width / 2, y2: scr.height }); }
          if (Math.abs(cy - scr.height / 2) < 6) { ny = r1(scr.height / 2 - d.origH / 2); activeG.push({ screenId: scr.id, x1: 0, y1: scr.height / 2, x2: scr.width, y2: scr.height / 2 }); }
          items.filter((o) => o.screenId === scr.id && o.id !== d.id).forEach((sib) => {
            if (Math.abs(nx - sib.x) < 5) { nx = sib.x; activeG.push({ screenId: scr.id, x1: sib.x, y1: Math.min(ny, sib.y), x2: sib.x, y2: Math.max(ny + d.origH, sib.y + sib.height) }); }
            if (Math.abs(ny - sib.y) < 5) { ny = sib.y; activeG.push({ screenId: scr.id, x1: Math.min(nx, sib.x), y1: sib.y, x2: Math.max(nx + d.origW, sib.x + sib.width), y2: sib.y }); }
          });
        }
        setGuides(activeG);
        const shiftX = nx - d.lastX, shiftY = ny - d.lastY;
        d.lastX = nx; d.lastY = ny;
        setItems((prev) => prev.map((it) => {
          if (it.id !== d.id) return it;
          const nodes = it.nodes ? it.nodes.map((n) => ({ x: r1(n.x + shiftX), y: r1(n.y + shiftY), cx: r1(n.cx + shiftX), cy: r1(n.cy + shiftY) })) : undefined;
          return { ...it, x: nx, y: ny, nodes };
        }));
        setDragBadge({ screenId: d.screenId, x: nx, y: ny + d.origH + 8, text: `${Math.round(d.origW)} × ${Math.round(d.origH)}` });
      }

      if (d.kind === 'resize') {
        const nw = Math.max(16, r1(d.origW + dx));
        const nh = Math.max(16, r1(d.origH + dy));
        updateItem(d.id, { width: nw, height: nh });
        setDragBadge({ screenId: d.screenId, x: d.origX, y: d.origY + nh + 8, text: `${Math.round(nw)} × ${Math.round(nh)}` });
      }

      if (d.kind === 'node' || d.kind === 'bend') {
        setItems((prev) => prev.map((it) => {
          if (it.id !== d.id || !it.nodes) return it;
          const nextNodes = it.nodes.map((n, idx) => {
            if (idx !== d.nodeIdx) return n;
            return d.kind === 'node'
              ? { ...n, x: r1(d.origNx + dx), y: r1(d.origNy + dy) }
              : { ...n, cx: r1(d.origCx + dx), cy: r1(d.origCy + dy) };
          });
          return { ...it, nodes: nextNodes };
        }));
      }
    };

    const onUp = () => {
      if (dragRef.current?.kind === 'create') setTool('select');
      dragRef.current = null;
      setGuides([]);
      setDragBadge(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [isActive, zoom, screens, items, updateItem]);

  // Live Code Generators (React + Tailwind, HTML/CSS, Clean SVG)
  const generatedCode = useMemo(() => {
    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
    const getScreenItems = (screen) => items.filter((item) => item.screenId === screen.id);
    const getFill = (item) => item.fillType === 'linear'
      ? `linear-gradient(135deg, ${item.fill}, ${item.fill2})`
      : item.fill;

    if (codeTab === 'svg') {
      const gap = 48;
      let offsetX = 0;
      const defs = [];
      const artboards = screens.map((screen) => {
        const x = offsetX;
        offsetX += screen.width + gap;
        const body = getScreenItems(screen).map((item) => {
          const fill = item.fillType === 'linear' ? `url(#g_${item.id})` : escapeHtml(item.fill);
          if (item.fillType === 'linear') {
            defs.push(`    <linearGradient id="g_${item.id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeHtml(item.fill)}"/><stop offset="100%" stop-color="${escapeHtml(item.fill2)}"/></linearGradient>`);
          }
          let markup;
          if (item.type === 'text') {
            const lines = String(item.text ?? '').split('\n').map((line, index) =>
              `<tspan x="${item.textAlign === 'center' ? item.x + item.width / 2 : item.textAlign === 'right' ? item.x + item.width : item.x}" dy="${index === 0 ? 0 : item.fontSize * 1.2}">${escapeHtml(line)}</tspan>`
            ).join('');
            const anchor = item.textAlign === 'center' ? 'middle' : item.textAlign === 'right' ? 'end' : 'start';
            markup = `    <text x="${item.x}" y="${item.y + item.fontSize}" text-anchor="${anchor}" fill="${escapeHtml(item.fill)}" font-family="${escapeHtml(item.fontFamily)}" font-size="${item.fontSize}" font-weight="${escapeHtml(item.fontWeight)}" opacity="${item.opacity}">${lines}</text>`;
          } else if (item.type === 'ellipse') {
            markup = `    <ellipse cx="${item.x + item.width / 2}" cy="${item.y + item.height / 2}" rx="${item.width / 2}" ry="${item.height / 2}" fill="${fill}" opacity="${item.opacity}"/>`;
          } else if (item.type === 'vector') {
            markup = `    <path d="${escapeHtml(buildQuadraticPath(item.nodes))}" fill="${fill}" opacity="${item.opacity}"/>`;
          } else {
            markup = `    <rect x="${item.x}" y="${item.y}" width="${item.width}" height="${item.height}" rx="${item.rx}" fill="${fill}" opacity="${item.opacity}"/>`;
          }
          return item.linkTo
            ? `    <a href="#${escapeHtml(item.linkTo)}" aria-label="Go to ${escapeHtml(screens.find((target) => target.id === item.linkTo)?.name || 'linked screen')}">\n${markup}\n    </a>`
            : markup;
        }).join('\n');
        return `  <g id="${escapeHtml(screen.id)}" transform="translate(${x} 0)"><rect width="${screen.width}" height="${screen.height}" fill="${escapeHtml(screen.bg)}"/>\n${body}\n  </g>`;
      }).join('\n');
      const width = Math.max(1, offsetX - gap);
      const height = Math.max(1, ...screens.map((screen) => screen.height));
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">\n${defs.length ? `  <defs>\n${[...new Set(defs)].join('\n')}\n  </defs>\n` : ''}${artboards}\n</svg>`;
    }

    if (codeTab === 'html') {
      const screensMarkup = screens.map((screen) => {
        const elements = getScreenItems(screen).map((item) => {
          const linkAttrs = item.linkTo
            ? ` data-link-to="${escapeHtml(item.linkTo)}" data-transition="${escapeHtml(item.transition)}"`
            : '';
          const shared = `position:absolute;left:${item.x}px;top:${item.y}px;width:${item.width}px;height:${item.height}px;opacity:${item.opacity};${item.linkTo ? 'cursor:pointer;' : ''}`;
          if (item.type === 'text') {
            return `      <div${linkAttrs} style="${shared}font-family:${escapeHtml(item.fontFamily)};font-size:${item.fontSize}px;font-weight:${escapeHtml(item.fontWeight)};text-align:${escapeHtml(item.textAlign)};color:${escapeHtml(item.fill)};white-space:pre-wrap;">${escapeHtml(item.text)}</div>`;
          }
          if (item.type === 'vector') {
            const fill = item.fillType === 'linear' ? `url(#g_${item.id})` : escapeHtml(item.fill);
            return `      <svg${linkAttrs} viewBox="${item.x} ${item.y} ${item.width} ${item.height}" style="${shared}overflow:visible"><path d="${escapeHtml(buildQuadraticPath(item.nodes))}" fill="${fill}" opacity="${item.opacity}"/></svg>`;
          }
          const bg = item.fillType === 'linear'
            ? `linear-gradient(135deg, ${escapeHtml(item.fill)}, ${escapeHtml(item.fill2)})`
            : escapeHtml(item.fill);
          return `      <div${linkAttrs} style="${shared}background:${bg};border-radius:${item.type === 'ellipse' ? '50%' : `${item.rx}px`};${item.shadow ? 'box-shadow:0 12px 24px rgba(15,23,42,.16);' : ''}${item.glass ? 'backdrop-filter:blur(12px);' : ''}"></div>`;
        }).join('\n');
        const gradients = getScreenItems(screen).filter((item) => item.fillType === 'linear').map((item) =>
          `    <linearGradient id="g_${item.id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeHtml(item.fill)}"/><stop offset="100%" stop-color="${escapeHtml(item.fill2)}"/></linearGradient>`
        ).join('\n');
        return `    <section class="vf-screen" data-screen-id="${escapeHtml(screen.id)}" style="display:${screen.id === screens[0]?.id ? 'block' : 'none'};width:${screen.width}px;height:${screen.height}px;background:${escapeHtml(screen.bg)}">\n${gradients ? `      <svg aria-hidden="true" width="0" height="0"><defs>\n${gradients}\n      </defs></svg>\n` : ''}${elements}\n    </section>`;
      }).join('\n');
      return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>VectorForge Prototype</title>
  <style>body{margin:0;padding:24px;background:#0f172a;font-family:Inter,system-ui,sans-serif}.vf-screen{position:relative;overflow:hidden;margin:auto;transition:opacity .16s ease,transform .16s ease}.vf-screen [data-link-to]{cursor:pointer}.vf-exit-dissolve{opacity:0}.vf-exit-slide{opacity:0;transform:translateX(-16px)}@keyframes vfEnterSlide{from{opacity:.4;transform:translateX(16px)}to{opacity:1;transform:translateX(0)}}</style>
</head>
<body>
  <main id="vf-prototype">
${screensMarkup}
  </main>
  <script>
    const root = document.getElementById('vf-prototype');
    root.addEventListener('click', (event) => {
      const target = event.target.closest('[data-link-to]');
      if (!target) return;
      const nextId = target.dataset.linkTo;
      const nextScreen = root.querySelector('[data-screen-id="' + CSS.escape(nextId) + '"]');
      if (!nextScreen) return;
      const currentScreen = target.closest('.vf-screen');
      if (!currentScreen || currentScreen === nextScreen || nextScreen.style.display !== 'none') return;
      const showNext = () => {
        currentScreen.style.display = 'none';
        currentScreen.classList.remove('vf-exit-dissolve', 'vf-exit-slide');
        nextScreen.style.display = 'block';
        if (target.dataset.transition === 'Slide') {
          nextScreen.style.animation = 'vfEnterSlide .16s ease both';
          window.setTimeout(() => { nextScreen.style.animation = ''; }, 180);
        }
      };
      if (target.dataset.transition === 'Dissolve' || target.dataset.transition === 'Slide') {
        currentScreen.classList.add(target.dataset.transition === 'Slide' ? 'vf-exit-slide' : 'vf-exit-dissolve');
        window.setTimeout(showNext, 160);
      } else {
        showNext();
      }
    });
  </script>
</body>
</html>`;
    }

    const screenData = screens.map((screen) => ({
      id: screen.id,
      width: screen.width,
      height: screen.height,
      bg: screen.bg,
      items: getScreenItems(screen).map((item) => ({
        ...item,
        path: item.type === 'vector' ? buildQuadraticPath(item.nodes) : undefined
      }))
    }));
    return `import React, { useState } from 'react';

const screens = ${JSON.stringify(screenData, null, 2)};

export default function GeneratedPrototype() {
  const [screenId, setScreenId] = useState(screens[0]?.id);
  const [transition, setTransition] = useState('');
  const screen = screens.find((entry) => entry.id === screenId) || screens[0];
  const navigate = (id, type) => {
    setTransition(type === 'Dissolve' ? 'vf-dissolve' : type === 'Slide' ? 'vf-slide' : '');
    setScreenId(id);
    window.setTimeout(() => setTransition(''), 180);
  };
  if (!screen) return null;
  return (
    <div key={screen.id} className={transition} style={{ position: 'relative', width: screen.width, height: screen.height, background: screen.bg, overflow: 'hidden' }}>
    <style>{\`.vf-dissolve { animation: vf-dissolve .18s ease both; } .vf-slide { animation: vf-slide .18s ease both; } @keyframes vf-dissolve { from { opacity: .2; } to { opacity: 1; } } @keyframes vf-slide { from { opacity: .4; transform: translateX(16px); } to { opacity: 1; transform: translateX(0); } }\`}</style>
    {screen.items.map((item) => {
        const style = { position: 'absolute', left: item.x, top: item.y, width: item.width, height: item.height, opacity: item.opacity };
        const onClick = item.linkTo ? () => navigate(item.linkTo, item.transition) : undefined;
        if (item.type === 'text') return <div key={item.id} onClick={onClick} style={{ ...style, fontFamily: item.fontFamily, fontSize: item.fontSize, fontWeight: item.fontWeight, textAlign: item.textAlign, color: item.fill, whiteSpace: 'pre-wrap', cursor: item.linkTo ? 'pointer' : undefined }}>{item.text}</div>;
        if (item.type === 'vector') return <svg key={item.id} onClick={onClick} viewBox={\`\${item.x} \${item.y} \${item.width} \${item.height}\`} style={{ ...style, overflow: 'visible', cursor: item.linkTo ? 'pointer' : undefined }}><defs><linearGradient id={\`g_\${item.id}\`} x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor={item.fill} /><stop offset="100%" stopColor={item.fill2} /></linearGradient></defs><path d={item.path} fill={item.fillType === 'linear' ? \`url(#g_\${item.id})\` : item.fill} opacity={item.opacity} /></svg>;
        const background = item.fillType === 'linear' ? \`linear-gradient(135deg, \${item.fill}, \${item.fill2})\` : item.fill;
        return <div key={item.id} onClick={onClick} style={{ ...style, background, borderRadius: item.type === 'ellipse' ? '50%' : item.rx, boxShadow: item.shadow ? '0 12px 24px rgba(15,23,42,.16)' : undefined, backdropFilter: item.glass ? 'blur(12px)' : undefined, cursor: item.linkTo ? 'pointer' : undefined }} />;
      })}
    </div>
  );
}`;
  }, [items, screens, codeTab]);

  // Advanced Color Picker HSV Calculations for Selected Item
  const selRgb = useMemo(() => hexToRgb(selectedItem?.fill || '#0EA5E9'), [selectedItem?.fill]);
  const selHsv = useMemo(() => rgbToHsv(selRgb.r, selRgb.g, selRgb.b), [selRgb]);
  const selReadout = useMemo(() => getColorReadout(selectedItem?.fill || '#0EA5E9'), [selectedItem?.fill]);
  const selScreen = useMemo(() => screens.find((s) => s.id === selectedItem?.screenId) || activeScreen, [screens, selectedItem, activeScreen]);
  const wcagRatio = useMemo(() => getWcagRatio(selectedItem?.fill || '#0EA5E9', selScreen?.bg || '#FFFFFF'), [selectedItem?.fill, selScreen?.bg]);

  const handleSvPointer = (e) => {
    if (!svBoxRef.current || !selectedItem) return;
    const rect = svBoxRef.current.getBoundingClientRect();
    const s = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
    const v = clamp((1 - (e.clientY - rect.top) / rect.height) * 100, 0, 100);
    const { r, g, b } = hsvToRgb(selHsv.h, s, v);
    updateItem(selectedItem.id, { fill: rgbToHex(r, g, b) });
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 text-slate-800 select-none overflow-hidden font-sans">
      {/* 1. TOP BAR */}
      <header className="h-12 bg-white border-b border-slate-200 px-4 flex items-center justify-between z-30 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Spline className="w-4 h-4" />
            </div>
            <span>VectorForge Studio</span>
          </div>
          <div className="h-4 w-px bg-slate-200" />
          <div className="flex items-center gap-1.5">
            <select
              value={activeScreen.id}
              onChange={(e) => setActiveScreenId(e.target.value)}
              aria-label="Active screen"
              className="text-xs font-medium bg-slate-100 hover:bg-slate-200/70 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none"
            >
              {screens.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.width}×{s.height})</option>
              ))}
            </select>
            <input
              aria-label="Screen name"
              value={activeScreen.name}
              onChange={(e) => setScreens((prev) => prev.map((screen) => (
                screen.id === activeScreen.id ? { ...screen, name: e.target.value } : screen
              )))}
              className="w-24 rounded-lg bg-slate-100 px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
            <input
              aria-label="Screen background color"
              type="color"
              value={activeScreen.bg}
              onChange={(e) => setScreens((prev) => prev.map((screen) => (
                screen.id === activeScreen.id ? { ...screen, bg: e.target.value.toUpperCase() } : screen
              )))}
              className="h-7 w-8 cursor-pointer rounded border-0 bg-slate-100 p-1"
            />
            <button
              onClick={removeActiveScreen}
              disabled={screens.length <= 1}
              aria-label="Delete active screen"
              title={screens.length <= 1 ? 'At least one screen is required' : 'Delete active screen'}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            onClick={() => addScreen(`Desktop ${screens.length + 1}`, 1280, 800)}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700 flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Desktop 1280×800
          </button>
          <button
            onClick={() => addScreen(`Mobile ${screens.length + 1}`, 390, 844)}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700 flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Mobile 390×844
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onReturn}
            title="Return to VectorForge Editor"
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            Editor
          </button>
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-xs">
            <button onClick={() => setZoom((z) => clamp(r1(z - 0.1), 0.25, 2))} className="p-1.5 hover:bg-white rounded-md"><ZoomOut className="w-3.5 h-3.5" /></button>
            <span className="px-2 font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => clamp(r1(z + 0.1), 0.25, 2))} className="p-1.5 hover:bg-white rounded-md"><ZoomIn className="w-3.5 h-3.5" /></button>
          </div>
          <button
            onClick={() => { setPresentScreenId(activeScreen.id); setPresentOpen(true); }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> Present
          </button>
          <button
            onClick={() => setCodeOpen((o) => !o)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors ${codeOpen ? 'bg-sky-500 text-white border-sky-500' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
          >
            <Code2 className="w-3.5 h-3.5" /> Code
          </button>
        </div>
      </header>

      {/* MAIN BODY */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* 3. MULTI-SCREEN INFINITE CANVAS */}
        <main
          onPointerDown={handleCanvasPointerDown}
          style={{
            backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)',
            backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`
          }}
          className={`flex-1 relative overflow-hidden ${spaceDown ? 'cursor-grab' : tool === 'text' ? 'cursor-text' : 'cursor-default'}`}
        >
          <div
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}
            className="absolute top-0 left-0"
          >
            {/* Screens */}
            {screens.map((scr) => {
              const scrItems = items.filter((i) => i.screenId === scr.id);
              const isAct = scr.id === activeScreen.id;
              return (
                <div
                  key={scr.id}
                  style={{ left: scr.x, top: scr.y, width: scr.width, height: scr.height, backgroundColor: scr.bg }}
                  className={`absolute shadow-xl rounded-xs transition-shadow ${isAct ? 'ring-2 ring-sky-500/70' : 'ring-1 ring-slate-300'}`}
                >
                  {/* Screen Header Pill */}
                  <div
                    onPointerDown={(e) => { e.stopPropagation(); setActiveScreenId(scr.id); }}
                    className="absolute -top-7 left-0 flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    <span className={isAct ? 'text-sky-600' : ''}>{scr.name}</span>
                    <span className="text-[11px] font-mono text-slate-400">{scr.width}×{scr.height}</span>
                  </div>

                  {/* Screen Items */}
                  {scrItems.map((it) => {
                    const isSel = it.id === selectedId;
                    const isEditing = it.id === editingTextId;
                    const bg = it.fillType === 'linear' ? `linear-gradient(135deg, ${it.fill}, ${it.fill2})` : it.fill;

                    return (
                      <div
                        key={it.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setActiveScreenId(scr.id);
                          setSelectedId(it.id);
                          if (tool === 'bend' && it.type !== 'text') {
                            const nodes = toVectorNodes(it);
                            updateItem(it.id, { type: 'vector', nodes });
                            return;
                          }
                          dragRef.current = {
                            kind: 'move', id: it.id, screenId: scr.id,
                            startClientX: e.clientX, startClientY: e.clientY,
                            origX: it.x, origY: it.y, origW: it.width, origH: it.height,
                            lastX: it.x, lastY: it.y
                          };
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (it.type === 'text') setEditingTextId(it.id);
                          else {
                            const nodes = toVectorNodes(it);
                            updateItem(it.id, { type: 'vector', nodes });
                            setTool('bend');
                          }
                        }}
                        style={{ left: it.x, top: it.y, width: it.width, height: it.height, opacity: it.opacity }}
                        className={`absolute group ${isSel ? 'ring-2 ring-sky-500' : 'hover:ring-1 hover:ring-sky-400/60'}`}
                      >
                        {it.type === 'text' ? (
                          isEditing ? (
                            <textarea
                              ref={textInputRef}
                              value={it.text}
                              onChange={(e) => updateItem(it.id, { text: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); setEditingTextId(null); }
                              }}
                              onBlur={() => setEditingTextId(null)}
                              onPointerDown={(e) => e.stopPropagation()}
                              style={{ fontFamily: it.fontFamily, fontSize: it.fontSize, fontWeight: it.fontWeight, textAlign: it.textAlign, color: it.fill }}
                              className="w-full h-full bg-white/90 outline-2 outline-sky-500 resize-none p-0.5 leading-tight"
                            />
                          ) : (
                            <div
                              style={{ fontFamily: it.fontFamily, fontSize: it.fontSize, fontWeight: it.fontWeight, textAlign: it.textAlign, color: it.fill }}
                              className="w-full h-full whitespace-pre-wrap leading-tight"
                            >
                              {it.text}
                            </div>
                          )
                        ) : it.type === 'vector' ? (
                          <svg viewBox={`${it.x} ${it.y} ${it.width} ${it.height}`} className="w-full h-full overflow-visible">
                            {it.fillType === 'linear' && (
                              <defs>
                                <linearGradient id={`vg_${it.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                                  <stop offset="0%" stopColor={it.fill} /><stop offset="100%" stopColor={it.fill2} />
                                </linearGradient>
                              </defs>
                            )}
                            <path d={buildQuadraticPath(it.nodes)} fill={it.fillType === 'linear' ? `url(#vg_${it.id})` : it.fill} />
                          </svg>
                        ) : (
                          <div
                            style={{
                              background: bg,
                              borderRadius: it.type === 'ellipse' ? '9999px' : `${it.rx}px`
                            }}
                            className={`w-full h-full ${it.shadow ? 'shadow-xl shadow-slate-900/15' : ''} ${it.glass ? 'backdrop-blur-md border border-white/60' : ''}`}
                          />
                        )}

                        {/* Resize Handle */}
                        {isSel && tool !== 'bend' && !isEditing && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              dragRef.current = {
                                kind: 'resize', id: it.id, screenId: scr.id,
                                startClientX: e.clientX, startClientY: e.clientY,
                                origX: it.x, origY: it.y, origW: it.width, origH: it.height
                              };
                            }}
                            className="absolute -right-1.5 -bottom-1.5 w-3 h-3 bg-white border-2 border-sky-500 rounded-xs cursor-nwse-resize"
                          />
                        )}

                        {/* Direct Node & Edge Midpoint Bend Handles */}
                        {isSel && tool === 'bend' && it.type === 'vector' && it.nodes && (
                          <svg viewBox={`${it.x} ${it.y} ${it.width} ${it.height}`} className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
                            {it.nodes.map((n, idx) => (
                              <g key={idx} className="pointer-events-auto">
                                <circle
                                  cx={n.cx} cy={n.cy} r={4.5}
                                  fill="#38BDF8" stroke="#FFFFFF" strokeWidth={1.5}
                                  className="cursor-pointer"
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    dragRef.current = { kind: 'bend', id: it.id, nodeIdx: idx, startClientX: e.clientX, startClientY: e.clientY, origCx: n.cx, origCy: n.cy };
                                  }}
                                />
                                <rect
                                  x={n.x - 4.5} y={n.y - 4.5} width={9} height={9}
                                  fill="#FFFFFF" stroke="#0284C7" strokeWidth={2}
                                  className="cursor-move"
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    dragRef.current = { kind: 'node', id: it.id, nodeIdx: idx, startClientX: e.clientX, startClientY: e.clientY, origNx: n.x, origNy: n.y };
                                  }}
                                />
                              </g>
                            ))}
                          </svg>
                        )}
                      </div>
                    );
                  })}

                  {/* Smart Blue Dashed Alignment Guides */}
                  {guides.filter((g) => g.screenId === scr.id).map((g, idx) => (
                    <svg key={idx} className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
                      <line x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke="#0EA5E9" strokeWidth={1.2} strokeDasharray="4 3" />
                    </svg>
                  ))}

                  {/* Live Blue WxH Badge */}
                  {dragBadge && dragBadge.screenId === scr.id && (
                    <div
                      style={{ left: dragBadge.x, top: dragBadge.y }}
                      className="absolute px-2 py-0.5 rounded bg-sky-500 text-white font-mono text-[10px] font-semibold shadow-sm pointer-events-none whitespace-nowrap"
                    >
                      {dragBadge.text}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Live SVG Prototype Connector Arrows Between Screens */}
            <svg className="absolute top-0 left-0 w-[4000px] h-[3000px] pointer-events-none overflow-visible">
              <defs>
                <marker id="protoArrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,0 L8,4 L0,8 Z" fill="#0EA5E9" />
                </marker>
              </defs>
              {items.filter((i) => i.linkTo).map((it) => {
                const src = screens.find((s) => s.id === it.screenId);
                const dst = screens.find((s) => s.id === it.linkTo);
                if (!src || !dst) return null;
                const x1 = src.x + it.x + it.width;
                const y1 = src.y + it.y + it.height / 2;
                const x2 = dst.x;
                const y2 = dst.y + 60;
                const midX = (x1 + x2) / 2;
                return (
                  <path
                    key={`lnk_${it.id}`}
                    d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                    fill="none" stroke="#0EA5E9" strokeWidth={2} strokeDasharray="5 3"
                    markerEnd="url(#protoArrow)"
                  />
                );
              })}
            </svg>
          </div>

          {/* 2. FLOATING BOTTOM DOCK */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl rounded-2xl px-2 py-1.5 flex items-center gap-1 z-20"
          >
            {[
              { id: 'select', icon: MousePointer2, label: 'Move (V)' },
              { id: 'bend', icon: Spline, label: 'Node / Bend (A)' },
              { id: 'rect', icon: Square, label: 'Rectangle (R)' },
              { id: 'ellipse', icon: Circle, label: 'Ellipse (O)' },
              { id: 'polygon', icon: Hexagon, label: 'Polygon (P)' },
              { id: 'text', icon: Type, label: 'Text (T)' }
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  title={t.label}
                  onClick={() => {
                    if (t.id === 'bend' && selectedItem && selectedItem.type !== 'text') {
                      updateItem(selectedItem.id, { type: 'vector', nodes: toVectorNodes(selectedItem) });
                    }
                    setTool(t.id);
                  }}
                  className={`p-2 rounded-xl transition-colors ${tool === t.id ? 'bg-sky-500 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
            <div className="h-5 w-px bg-slate-200 mx-1" />
            <div className="flex items-center gap-1 text-[11px] font-medium">
              <span className="text-slate-400 px-1 flex items-center gap-1"><Sparkles className="w-3 h-3 text-sky-500" /> UI:</span>
              <button onClick={() => insertBlock('button')} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700">+ Button</button>
              <button onClick={() => insertBlock('card')} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700">+ Card</button>
              <button onClick={() => insertBlock('navbar')} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700">+ Navbar</button>
            </div>
          </div>
        </main>

        {/* 4. RIGHT INSPECTOR (DESIGN & PROTOTYPE TABS) */}
        <aside className="w-80 bg-white border-l border-slate-200 flex flex-col z-20 shrink-0 overflow-y-auto">
          <div className="grid grid-cols-2 border-b border-slate-200 p-1.5 bg-slate-50">
            {['design', 'prototype'].map((tab) => (
              <button
                key={tab}
                onClick={() => setInspectorTab(tab)}
                className={`py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${inspectorTab === tab ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {tab}
              </button>
            ))}
          </div>

          {!selectedItem ? (
            <div className="p-5 space-y-4">
              <div className="text-xs font-bold text-slate-900">Screen Properties — {activeScreen.name}</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="bg-slate-100 rounded-lg px-2.5 py-1.5 flex justify-between">
                  <span className="text-slate-400">W</span>
                  <input type="number" value={activeScreen.width} onChange={(e) => setScreens((p) => p.map((s) => s.id === activeScreen.id ? { ...s, width: +e.target.value || 320 } : s))} className="w-14 bg-transparent text-right font-mono" />
                </label>
                <label className="bg-slate-100 rounded-lg px-2.5 py-1.5 flex justify-between">
                  <span className="text-slate-400">H</span>
                  <input type="number" value={activeScreen.height} onChange={(e) => setScreens((p) => p.map((s) => s.id === activeScreen.id ? { ...s, height: +e.target.value || 320 } : s))} className="w-14 bg-transparent text-right font-mono" />
                </label>
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Layers className="w-3.5 h-3.5" /> Screen Layers</div>
                {items.filter((i) => i.screenId === activeScreen.id).map((it) => (
                  <button
                    key={it.id}
                    onClick={() => setSelectedId(it.id)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 flex items-center justify-between"
                  >
                    <span className="truncate font-medium">{it.name}</span>
                    <span className="text-[10px] text-slate-400 uppercase">{it.type}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : inspectorTab === 'prototype' ? (
            <div className="p-4 space-y-4 text-xs">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <ArrowRight className="w-4 h-4 text-sky-500" /> Interaction Link
              </div>
              <div className="space-y-1.5">
                <label className="text-slate-500 font-medium block">On Click → Navigate To</label>
                <select
                  value={selectedItem.linkTo || ''}
                  onChange={(e) => updateItem(selectedItem.id, { linkTo: e.target.value })}
                  className="w-full bg-slate-100 rounded-lg px-2.5 py-2 font-medium text-slate-800 focus:outline-none"
                >
                  <option value="">None (No Link)</option>
                  {screens.filter((s) => s.id !== selectedItem.screenId).map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.width}×{s.height})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-slate-500 font-medium block">Transition Animation</label>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                  {['Instant', 'Dissolve', 'Slide'].map((tr) => (
                    <button
                      key={tr}
                      onClick={() => updateItem(selectedItem.id, { transition: tr })}
                      className={`py-1 rounded-md font-medium ${selectedItem.transition === tr ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'}`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-4 text-xs">
              {/* Header & Delete */}
              <div className="flex items-center justify-between">
                <input
                  value={selectedItem.name}
                  onChange={(e) => updateItem(selectedItem.id, { name: e.target.value })}
                  className="font-bold text-slate-900 bg-transparent focus:outline-none w-48"
                />
                <button
                  onClick={() => { setItems((p) => p.filter((i) => i.id !== selectedItem.id)); setSelectedId(null); }}
                  className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Position & Size */}
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: 'X', key: 'x' }, { label: 'Y', key: 'y' },
                  { label: 'W', key: 'width' }, { label: 'H', key: 'height' }
                ].map((f) => (
                  <label key={f.key} className="bg-slate-100 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-400">{f.label}</span>
                    <input
                      type="number"
                      value={Math.round(selectedItem[f.key])}
                      onChange={(e) => updateItem(selectedItem.id, { [f.key]: +e.target.value || 0 })}
                      className="w-14 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                    />
                  </label>
                ))}
              </div>

              {/* Typography Controls for Text */}
              {selectedItem.type === 'text' && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="font-semibold text-slate-700 flex items-center justify-between">
                    <span>Typography</span>
                    <button onClick={() => setEditingTextId(selectedItem.id)} className="text-[11px] text-sky-600 hover:underline">Edit Text</button>
                  </div>
                  <select
                    value={selectedItem.fontFamily}
                    onChange={(e) => updateItem(selectedItem.id, { fontFamily: e.target.value })}
                    className="w-full bg-slate-100 rounded-lg px-2.5 py-1.5 font-medium"
                  >
                    {['Inter', 'Georgia', 'monospace', 'system-ui'].map((ff) => <option key={ff} value={ff}>{ff}</option>)}
                  </select>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input type="number" value={selectedItem.fontSize} onChange={(e) => updateItem(selectedItem.id, { fontSize: +e.target.value || 14 })} className="bg-slate-100 rounded-lg px-2 py-1.5 font-mono" />
                    <select value={selectedItem.fontWeight} onChange={(e) => updateItem(selectedItem.id, { fontWeight: e.target.value })} className="bg-slate-100 rounded-lg px-1.5 py-1.5">
                      <option value="400">Regular</option><option value="600">SemiBold</option><option value="700">Bold</option><option value="800">ExtraBold</option>
                    </select>
                    <select value={selectedItem.textAlign} onChange={(e) => updateItem(selectedItem.id, { textAlign: e.target.value })} className="bg-slate-100 rounded-lg px-1.5 py-1.5">
                      <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Advanced Color & Gradient Studio */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Fill & Color Studio</span>
                  <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${+wcagRatio >= 4.5 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                    WCAG {wcagRatio}:1
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-medium">
                  {['solid', 'linear'].map((ft) => (
                    <button
                      key={ft}
                      onClick={() => updateItem(selectedItem.id, { fillType: ft })}
                      className={`py-1 rounded-md capitalize ${selectedItem.fillType === ft ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'}`}
                    >
                      {ft === 'linear' ? 'Linear Gradient' : 'Solid'}
                    </button>
                  ))}
                </div>

                {/* 2D Saturation-Brightness Picker */}
                <div
                  ref={svBoxRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    handleSvPointer(e);
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons === 1) handleSvPointer(e);
                  }}
                  style={{ backgroundColor: `hsl(${selHsv.h}, 100%, 50%)` }}
                  className="w-full h-24 rounded-xl relative cursor-crosshair overflow-hidden border border-slate-200"
                >
                  <div className="absolute inset-0" style={{ background: 'linear-gradient(to right, #FFF, transparent)' }} />
                  <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, #000, transparent)' }} />
                  <div
                    style={{ left: `calc(${selHsv.s}% - 6px)`, top: `calc(${100 - selHsv.v}% - 6px)`, backgroundColor: selectedItem.fill }}
                    className="absolute w-3 h-3 rounded-full border-2 border-white shadow-sm pointer-events-none"
                  />
                </div>

                {/* Hue Slider */}
                <input
                  type="range" min={0} max={360} value={selHsv.h}
                  onChange={(e) => {
                    const { r, g, b } = hsvToRgb(+e.target.value, selHsv.s, selHsv.v);
                    updateItem(selectedItem.id, { fill: rgbToHex(r, g, b) });
                  }}
                  style={{ background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer"
                />

                {/* Opacity Slider */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400 w-12">Opacity</span>
                  <input
                    type="range" min={5} max={100} value={Math.round(selectedItem.opacity * 100)}
                    onChange={(e) => updateItem(selectedItem.id, { opacity: +e.target.value / 100 })}
                    className="flex-1 accent-sky-500"
                  />
                  <span className="font-mono text-[11px] w-8 text-right">{Math.round(selectedItem.opacity * 100)}%</span>
                </div>

                {/* Synced HEX + Gradient End Stop + RGB/HSL/OKLCH Readout */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text" value={selectedItem.fill}
                    onChange={(e) => updateItem(selectedItem.id, { fill: e.target.value })}
                    className="flex-1 bg-slate-100 rounded-lg px-2 py-1 font-mono text-[11px] uppercase"
                  />
                  {selectedItem.fillType === 'linear' && (
                    <input
                      type="color" value={selectedItem.fill2}
                      onChange={(e) => updateItem(selectedItem.id, { fill2: e.target.value.toUpperCase() })}
                      className="w-8 h-6 rounded cursor-pointer border-0"
                    />
                  )}
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2 font-mono text-[10px] text-slate-600 space-y-0.5">
                  <div>RGB: {selReadout.rgb}</div>
                  <div>HSL: {selReadout.hsl}</div>
                  <div>OKLCH: {selReadout.oklch}</div>
                </div>
              </div>

              {/* Effects Toggles */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="font-semibold text-slate-700">Effects & Radius</div>
                <div className="flex items-center justify-between bg-slate-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500">Corner Radius</span>
                  <input type="number" min={0} max={200} value={selectedItem.rx} onChange={(e) => updateItem(selectedItem.id, { rx: +e.target.value || 0 })} className="w-12 bg-transparent text-right font-mono" />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => updateItem(selectedItem.id, { shadow: !selectedItem.shadow })}
                    className={`py-1.5 rounded-lg border font-medium ${selectedItem.shadow ? 'bg-sky-50 border-sky-400 text-sky-700' : 'bg-white border-slate-200 text-slate-600'}`}
                  >
                    Drop Shadow
                  </button>
                  <button
                    onClick={() => updateItem(selectedItem.id, { glass: !selectedItem.glass })}
                    className={`py-1.5 rounded-lg border font-medium ${selectedItem.glass ? 'bg-sky-50 border-sky-400 text-sky-700' : 'bg-white border-slate-200 text-slate-600'}`}
                  >
                    Glass Blur
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* 6. LIVE CODE EXPORT DRAWER */}
        {codeOpen && (
          <div className="w-96 bg-slate-900 text-slate-100 border-l border-slate-800 flex flex-col z-30 shrink-0">
            <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex gap-1 bg-slate-800 p-0.5 rounded-lg text-[11px] font-semibold">
                {[
                  { id: 'react', label: 'React + Tailwind' },
                  { id: 'html', label: 'HTML / CSS' },
                  { id: 'svg', label: 'Clean SVG' }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setCodeTab(t.id)}
                    className={`px-2 py-1 rounded-md ${codeTab === t.id ? 'bg-sky-500 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => { navigator.clipboard?.writeText(generatedCode); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="flex-1 p-3.5 font-mono text-[11px] leading-relaxed text-sky-200 overflow-auto whitespace-pre-wrap select-all">
              {generatedCode}
            </pre>
          </div>
        )}
      </div>

      {/* 5. INTERACTIVE PRESENT MODE MODAL */}
      {presentOpen && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-50 flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-4xl flex items-center justify-between text-white mb-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Eye className="w-4 h-4 text-sky-400" />
              <span>Interactive Prototype — {screens.find((s) => s.id === presentScreenId)?.name}</span>
              <span className="text-xs text-slate-400">(Click linked buttons to navigate)</span>
            </div>
            <button onClick={() => setPresentOpen(false)} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1">
              <X className="w-4 h-4" /> Close
            </button>
          </div>

          {(() => {
            const pScr = screens.find((s) => s.id === presentScreenId) || screens[0];
            const pItems = items.filter((i) => i.screenId === pScr.id);
            return (
              <div
                style={{ width: pScr.width, height: pScr.height, backgroundColor: pScr.bg }}
                className={`relative rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ${presentAnim}`}
              >
                {pItems.map((it) => {
                  const bg = it.fillType === 'linear' ? `linear-gradient(135deg, ${it.fill}, ${it.fill2})` : it.fill;
                  const handleNav = () => {
                    if (!it.linkTo) return;
                    setPresentAnim(it.transition === 'Slide' ? 'translate-x-4 opacity-50' : it.transition === 'Dissolve' ? 'opacity-30' : '');
                    setTimeout(() => { setPresentScreenId(it.linkTo); setPresentAnim(''); }, it.transition === 'Instant' ? 0 : 160);
                  };
                  return (
                    <div
                      key={it.id}
                      onClick={handleNav}
                      style={{ left: it.x, top: it.y, width: it.width, height: it.height, opacity: it.opacity }}
                      className={`absolute ${it.linkTo ? 'cursor-pointer hover:scale-[1.02] transition-transform' : ''}`}
                    >
                      {it.type === 'text' ? (
                        <div style={{ fontFamily: it.fontFamily, fontSize: it.fontSize, fontWeight: it.fontWeight, textAlign: it.textAlign, color: it.fill }} className="whitespace-pre-wrap leading-tight">
                          {it.text}
                        </div>
                      ) : it.type === 'vector' ? (
                        <svg viewBox={`${it.x} ${it.y} ${it.width} ${it.height}`} className="w-full h-full overflow-visible">
                          <path d={buildQuadraticPath(it.nodes)} fill={it.fill} />
                        </svg>
                      ) : (
                        <div style={{ background: bg, borderRadius: it.type === 'ellipse' ? '9999px' : `${it.rx}px` }} className={`w-full h-full ${it.shadow ? 'shadow-xl' : ''} ${it.glass ? 'backdrop-blur-md' : ''}`} />
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}