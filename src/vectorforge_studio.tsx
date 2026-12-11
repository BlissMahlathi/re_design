import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import PrototypeStudio from "./vectorforge_studio(2).tsx";
import {
  MousePointer2,
  MousePointer,
  Spline,
  Frame,
  Square,
  Circle,
  Minus,
  Hexagon,
  Star,
  PenTool,
  Type,
  Code2,
  Undo2,
  Redo2,
  Grid,
  Magnet,
  ZoomIn,
  ZoomOut,
  Copy,
  Download,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  CopyPlus,
  ChevronUp,
  ChevronDown,
  AlignLeft,
  AlignCenterHorizontal,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  FlipHorizontal2,
  FlipVertical2,
  Link2,
  Unlink2,
  Plus,
  Upload,
  Check,
  Sparkles,
  X,
  Layers,
  LayoutTemplate,
  SlidersHorizontal,
  Sun,
  Droplets,
  CornerUpLeft,
  Scissors,
  RotateCw,
  GripVertical,
} from "lucide-react";

// ============================================================================
// UTILITY & GEOMETRY HELPERS
// ============================================================================

const uid = () => "el_" + Math.random().toString(36).substring(2, 9);
const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
const round2 = (num) => Math.round(num * 100) / 100;
const round1 = (num) => Math.round(num * 10) / 10;

function rotatePoint(px, py, cx, cy, angleDeg) {
  if (!angleDeg) return { x: px, y: py };
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

function normalizeHex(hex) {
  if (!hex) return "#D9D9D9";
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (/^[0-9a-fA-F]{6}$/.test(h)) {
    return "#" + h.toUpperCase();
  }
  return "#D9D9D9";
}

function getPolygonVertices(x, y, width, height, sides = 6) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rx = Math.max(0.5, width / 2);
  const ry = Math.max(0.5, height / 2);
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
    pts.push({
      x: round2(cx + rx * Math.cos(angle)),
      y: round2(cy + ry * Math.sin(angle)),
    });
  }
  return pts;
}

function getPolygonPoints(x, y, width, height, sides = 6) {
  return getPolygonVertices(x, y, width, height, sides)
    .map((p) => `${p.x},${p.y}`)
    .join(" ");
}

function getStarVertices(x, y, width, height, points = 5, innerRatio = 0.45) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rxOuter = Math.max(0.5, width / 2);
  const ryOuter = Math.max(0.5, height / 2);
  const rxInner = rxOuter * innerRatio;
  const ryInner = ryOuter * innerRatio;
  const totalVertices = points * 2;
  const pts = [];

  for (let i = 0; i < totalVertices; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const isOuter = i % 2 === 0;
    const rx = isOuter ? rxOuter : rxInner;
    const ry = isOuter ? ryOuter : ryInner;
    pts.push({
      x: round2(cx + rx * Math.cos(angle)),
      y: round2(cy + ry * Math.sin(angle)),
    });
  }
  return pts;
}

function getStarPoints(x, y, width, height, points = 5, innerRatio = 0.45) {
  return getStarVertices(x, y, width, height, points, innerRatio)
    .map((p) => `${p.x},${p.y}`)
    .join(" ");
}

/**
 * Builds an SVG `d` path string from editable Bezier nodes,
 * optionally applying corner rounding on sharp corner vertices when `cornerRadius > 0`.
 */
function buildBezierPathD(nodes = [], closed = true, cornerRadius = 0) {
  if (!nodes || nodes.length === 0) return "";
  if (nodes.length === 1) {
    return `M ${round2(nodes[0].x)} ${round2(nodes[0].y)}`;
  }

  // If cornerRadius > 0 and nodes are straight-line corners, round each corner smoothly
  if (cornerRadius > 0 && closed && nodes.length >= 3) {
    const hasHandles = nodes.some(
      (n) =>
        Math.hypot(n.handleIn?.x || 0, n.handleIn?.y || 0) > 0.2 ||
        Math.hypot(n.handleOut?.x || 0, n.handleOut?.y || 0) > 0.2,
    );
    if (!hasHandles) {
      const len = nodes.length;
      let d = "";
      for (let i = 0; i < len; i++) {
        const prev = nodes[(i - 1 + len) % len];
        const curr = nodes[i];
        const next = nodes[(i + 1) % len];

        const v1x = prev.x - curr.x;
        const v1y = prev.y - curr.y;
        const v2x = next.x - curr.x;
        const v2y = next.y - curr.y;

        const d1 = Math.hypot(v1x, v1y);
        const d2 = Math.hypot(v2x, v2y);
        const r = Math.min(cornerRadius, d1 * 0.45, d2 * 0.45);

        if (r < 0.5 || d1 === 0 || d2 === 0) {
          d +=
            i === 0
              ? `M ${round2(curr.x)} ${round2(curr.y)}`
              : ` L ${round2(curr.x)} ${round2(curr.y)}`;
        } else {
          const p1x = round2(curr.x + (v1x / d1) * r);
          const p1y = round2(curr.y + (v1y / d1) * r);
          const p2x = round2(curr.x + (v2x / d2) * r);
          const p2y = round2(curr.y + (v2y / d2) * r);
          d += i === 0 ? `M ${p1x} ${p1y}` : ` L ${p1x} ${p1y}`;
          d += ` Q ${round2(curr.x)} ${round2(curr.y)} ${p2x} ${p2y}`;
        }
      }
      return d + " Z";
    }
  }

  const segCount = closed ? nodes.length : nodes.length - 1;
  let d = `M ${round2(nodes[0].x)} ${round2(nodes[0].y)}`;

  for (let i = 0; i < segCount; i++) {
    const curr = nodes[i];
    const next = nodes[(i + 1) % nodes.length];
    const c1x = round2(curr.x + (curr.handleOut?.x || 0));
    const c1y = round2(curr.y + (curr.handleOut?.y || 0));
    const c2x = round2(next.x + (next.handleIn?.x || 0));
    const c2y = round2(next.y + (next.handleIn?.y || 0));

    const isStraight =
      Math.abs(c1x - curr.x) < 0.05 &&
      Math.abs(c1y - curr.y) < 0.05 &&
      Math.abs(c2x - next.x) < 0.05 &&
      Math.abs(c2y - next.y) < 0.05;

    if (isStraight) {
      d += ` L ${round2(next.x)} ${round2(next.y)}`;
    } else {
      d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${round2(next.x)} ${round2(next.y)}`;
    }
  }

  if (closed && nodes.length > 2) {
    d += " Z";
  }
  return d;
}

/**
 * Evaluates a point along a cubic Bezier segment at parameter t in [0, 1]
 */
function evalCubicBezier(a, b, t) {
  const mt = 1 - t;
  const p0x = a.x;
  const p0y = a.y;
  const p1x = a.x + (a.handleOut?.x || 0);
  const p1y = a.y + (a.handleOut?.y || 0);
  const p2x = b.x + (b.handleIn?.x || 0);
  const p2y = b.y + (b.handleIn?.y || 0);
  const p3x = b.x;
  const p3y = b.y;

  const x =
    mt * mt * mt * p0x +
    3 * mt * mt * t * p1x +
    3 * mt * t * t * p2x +
    t * t * t * p3x;
  const y =
    mt * mt * mt * p0y +
    3 * mt * mt * t * p1y +
    3 * mt * t * t * p2y +
    t * t * t * p3y;

  return { x: round2(x), y: round2(y) };
}

/**
 * Computes tight bounding box for a Bezier node path
 */
function computeNodesBounds(nodes = []) {
  if (!nodes || nodes.length === 0) {
    return { x: 0, y: 0, width: 10, height: 10 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const includePt = (px, py) => {
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  };

  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    includePt(a.x, a.y);
    for (let s = 1; s < 12; s++) {
      const pt = evalCubicBezier(a, b, s / 12);
      includePt(pt.x, pt.y);
    }
  }

  return {
    x: round2(minX),
    y: round2(minY),
    width: Math.max(2, round2(maxX - minX)),
    height: Math.max(2, round2(maxY - minY)),
  };
}

function transformShapeNodes(nodes, oldBox, newBox) {
  if (!nodes || nodes.length === 0) return nodes;
  const sx = oldBox.width > 0.01 ? newBox.width / oldBox.width : 1;
  const sy = oldBox.height > 0.01 ? newBox.height / oldBox.height : 1;
  return nodes.map((n) => ({
    ...n,
    x: round2(newBox.x + (n.x - oldBox.x) * sx),
    y: round2(newBox.y + (n.y - oldBox.y) * sy),
    handleIn: {
      x: round2((n.handleIn?.x || 0) * sx),
      y: round2((n.handleIn?.y || 0) * sy),
    },
    handleOut: {
      x: round2((n.handleOut?.x || 0) * sx),
      y: round2((n.handleOut?.y || 0) * sy),
    },
  }));
}

function flipShapeNodes(nodes, box, axis) {
  if (!nodes || nodes.length === 0) return nodes;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return nodes.map((n) => ({
    ...n,
    x: axis === "h" ? round2(2 * cx - n.x) : n.x,
    y: axis === "v" ? round2(2 * cy - n.y) : n.y,
    handleIn: {
      x: axis === "h" ? round2(-(n.handleIn?.x || 0)) : n.handleIn?.x || 0,
      y: axis === "v" ? round2(-(n.handleIn?.y || 0)) : n.handleIn?.y || 0,
    },
    handleOut: {
      x: axis === "h" ? round2(-(n.handleOut?.x || 0)) : n.handleOut?.x || 0,
      y: axis === "v" ? round2(-(n.handleOut?.y || 0)) : n.handleOut?.y || 0,
    },
  }));
}

/**
 * Converts any primitive shape into an editable Bezier vector path
 */
function convertShapeToVector(shape) {
  if (shape.type === "vector" && shape.nodes?.length) {
    return shape;
  }

  const cx = shape.x + shape.width / 2;
  const cy = shape.y + shape.height / 2;
  const rot = shape.rotation || 0;
  let nodes = [];
  let closed = true;

  if (shape.type === "rect") {
    const { x, y, width: w, height: h } = shape;
    const raw = [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
    nodes = raw.map((pt) => {
      const rp = rotatePoint(pt.x, pt.y, cx, cy, rot);
      return {
        x: round2(rp.x),
        y: round2(rp.y),
        handleIn: { x: 0, y: 0 },
        handleOut: { x: 0, y: 0 },
        mode: "corner",
      };
    });
  } else if (shape.type === "ellipse") {
    const rx = shape.width / 2;
    const ry = shape.height / 2;
    const k = 0.55228475;
    const ox = rx * k;
    const oy = ry * k;
    const raw = [
      { x: cx, y: cy - ry, inX: -ox, inY: 0, outX: ox, outY: 0 },
      { x: cx + rx, y: cy, inX: 0, inY: -oy, outX: 0, outY: oy },
      { x: cx, y: cy + ry, inX: ox, inY: 0, outX: -ox, outY: 0 },
      { x: cx - rx, y: cy, inX: 0, inY: oy, outX: 0, outY: -oy },
    ];
    nodes = raw.map((item) => {
      const rp = rotatePoint(item.x, item.y, cx, cy, rot);
      const rIn = rotatePoint(item.inX, item.inY, 0, 0, rot);
      const rOut = rotatePoint(item.outX, item.outY, 0, 0, rot);
      return {
        x: round2(rp.x),
        y: round2(rp.y),
        handleIn: { x: round2(rIn.x), y: round2(rIn.y) },
        handleOut: { x: round2(rOut.x), y: round2(rOut.y) },
        mode: "smooth",
      };
    });
  } else if (shape.type === "polygon") {
    const verts = getPolygonVertices(
      shape.x,
      shape.y,
      shape.width,
      shape.height,
      shape.sides || 6,
    );
    nodes = verts.map((pt) => {
      const rp = rotatePoint(pt.x, pt.y, cx, cy, rot);
      return {
        x: round2(rp.x),
        y: round2(rp.y),
        handleIn: { x: 0, y: 0 },
        handleOut: { x: 0, y: 0 },
        mode: "corner",
      };
    });
  } else if (shape.type === "star") {
    const verts = getStarVertices(
      shape.x,
      shape.y,
      shape.width,
      shape.height,
      shape.points || 5,
      shape.innerRadius || 0.45,
    );
    nodes = verts.map((pt) => {
      const rp = rotatePoint(pt.x, pt.y, cx, cy, rot);
      return {
        x: round2(rp.x),
        y: round2(rp.y),
        handleIn: { x: 0, y: 0 },
        handleOut: { x: 0, y: 0 },
        mode: "corner",
      };
    });
  } else if (shape.type === "line") {
    closed = false;
    const x1 = shape.x;
    const y1 = shape.lineDir === "bl-tr" ? shape.y + shape.height : shape.y;
    const x2 = shape.x + shape.width;
    const y2 = shape.lineDir === "bl-tr" ? shape.y : shape.y + shape.height;
    nodes = [
      rotatePoint(x1, y1, cx, cy, rot),
      rotatePoint(x2, y2, cx, cy, rot),
    ].map((pt) => ({
      x: round2(pt.x),
      y: round2(pt.y),
      handleIn: { x: 0, y: 0 },
      handleOut: { x: 0, y: 0 },
      mode: "corner",
    }));
  } else if (shape.type === "path") {
    closed = false;
    const pts = (shape.normPoints || []).map((np) => {
      const wx = shape.x + np.x * shape.width;
      const wy = shape.y + np.y * shape.height;
      return rotatePoint(wx, wy, cx, cy, rot);
    });
    nodes = pts.map((pt, idx) => {
      const prev = pts[idx - 1];
      const next = pts[idx + 1];
      let handleIn = { x: 0, y: 0 };
      let handleOut = { x: 0, y: 0 };
      if (prev && next) {
        const tx = (next.x - prev.x) * 0.22;
        const ty = (next.y - prev.y) * 0.22;
        handleIn = { x: round2(-tx), y: round2(-ty) };
        handleOut = { x: round2(tx), y: round2(ty) };
      }
      return {
        x: round2(pt.x),
        y: round2(pt.y),
        handleIn,
        handleOut,
        mode: prev && next ? "smooth" : "corner",
      };
    });
  } else {
    return shape;
  }

  const bounds = computeNodesBounds(nodes);
  return {
    ...shape,
    type: "vector",
    name: shape.name.includes("Vector") ? shape.name : `${shape.name}`,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    rotation: 0,
    nodes,
    closed,
    fillNone: closed ? shape.fillNone : true,
    strokeNone: closed ? shape.strokeNone : false,
    stroke:
      !closed && shape.strokeNone
        ? shape.fill || "#0EA5E9"
        : shape.stroke || "#0EA5E9",
  };
}

function getSmoothPathD(x, y, width, height, normPoints = []) {
  if (!normPoints || normPoints.length === 0) return "";
  const abs = normPoints.map((p) => ({
    x: round2(x + p.x * width),
    y: round2(y + p.y * height),
  }));
  if (abs.length === 1) return `M ${abs[0].x} ${abs[0].y}`;
  if (abs.length === 2)
    return `M ${abs[0].x} ${abs[0].y} L ${abs[1].x} ${abs[1].y}`;
  let d = `M ${abs[0].x} ${abs[0].y}`;
  for (let i = 1; i < abs.length - 1; i++) {
    const midX = round2((abs[i].x + abs[i + 1].x) / 2);
    const midY = round2((abs[i].y + abs[i + 1].y) / 2);
    d += ` Q ${abs[i].x} ${abs[i].y} ${midX} ${midY}`;
  }
  const last = abs[abs.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

function simplifyPoints(points, tolerance = 1.8) {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;

  const perpDist = (pt, lineStart, lineEnd) => {
    const dx = lineEnd.x - lineStart.x;
    const dy = lineEnd.y - lineStart.y;
    const mag = Math.hypot(dx, dy);
    if (mag === 0) return Math.hypot(pt.x - lineStart.x, pt.y - lineStart.y);
    const u =
      ((pt.x - lineStart.x) * dx + (pt.y - lineStart.y) * dy) / (mag * mag);
    const ix = lineStart.x + u * dx;
    const iy = lineStart.y + u * dy;
    return Math.hypot(pt.x - ix, pt.y - iy);
  };

  for (let i = 1; i < end; i++) {
    const d = perpDist(points[i], points[0], points[end]);
    if (d > maxDist) {
      index = i;
      maxDist = d;
    }
  }

  if (maxDist > tolerance) {
    const left = simplifyPoints(points.slice(0, index + 1), tolerance);
    const right = simplifyPoints(points.slice(index), tolerance);
    return left.slice(0, -1).concat(right);
  }
  return [points[0], points[end]];
}

/**
 * Finds the closest segment index & parameter t on a vector shape's edges
 */
function findClosestSegment(nodes, closed, px, py, maxDist = 14) {
  if (!nodes || nodes.length < 2) return null;
  const segCount = closed ? nodes.length : nodes.length - 1;
  let best = null;

  for (let i = 0; i < segCount; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    const samples = 24;
    for (let s = 0; s <= samples; s++) {
      const t = s / samples;
      const pt = evalCubicBezier(a, b, t);
      const dist = Math.hypot(px - pt.x, py - pt.y);
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = { segIdx: i, t, dist, point: pt };
      }
    }
  }
  return best;
}

// ============================================================================
// EFFECTS & DEFAULT SHAPE FACTORY
// ============================================================================

const createDefaultEffect = (type = "glass") => {
  const base = {
    id: uid(),
    type, // 'glass' | 'drop-shadow' | 'inner-shadow' | 'layer-blur' | 'background-blur'
    visible: true,
  };
  if (type === "glass") {
    return {
      ...base,
      lightAngle: -45,
      lightIntensity: 80,
      refraction: 80,
      depth: 20,
      dispersion: 50,
      frost: 4,
      splay: 0,
    };
  }
  if (type === "drop-shadow") {
    return {
      ...base,
      x: 0,
      y: 8,
      blur: 16,
      spread: 0,
      color: "#0F172A",
      opacity: 18,
    };
  }
  if (type === "inner-shadow") {
    return {
      ...base,
      x: 0,
      y: 2,
      blur: 6,
      color: "#FFFFFF",
      opacity: 65,
    };
  }
  if (type === "layer-blur") {
    return {
      ...base,
      radius: 8,
    };
  }
  if (type === "background-blur") {
    return {
      ...base,
      radius: 12,
    };
  }
  return base;
};

const createDefaultShape = (type, overrides = {}) => {
  const base = {
    id: uid(),
    type,
    name: `${type.charAt(0).toUpperCase() + type.slice(1)}`,
    x: 120,
    y: 120,
    width: 160,
    height: 110,
    rotation: 0,
    fill: "#0EA5E9",
    fillOpacity: 100,
    fillNone: type === "line" || type === "path",
    stroke: "#0F172A",
    strokeOpacity: 100,
    strokeNone: type !== "line" && type !== "path",
    strokeWidth: type === "line" || type === "path" ? 3 : 1,
    strokePosition: "inside", // 'inside' | 'center' | 'outside'
    strokeStyle: "solid",
    strokeLinecap: "round",
    opacity: 1,
    visible: true,
    locked: false,
    rx: 0,
    sides: 6,
    points: 5,
    innerRadius: 0.45,
    text: "Re-Designer",
    fontSize: 30,
    fontWeight: "700",
    normPoints: [],
    lineDir: "tl-br",
    nodes: [],
    closed: true,
    effects: [],
  };
  return { ...base, ...overrides };
};

const FRAME_PRESETS = [
  { label: "Icon 24 × 24", width: 24, height: 24 },
  { label: "Icon 64 × 64", width: 64, height: 64 },
  { label: "App Icon 512 × 512", width: 512, height: 512 },
  { label: "Studio 640 × 480", width: 640, height: 480 },
  { label: "Social Card 800 × 500", width: 800, height: 500 },
  { label: "Hero 1200 × 630", width: 1200, height: 630 },
];

const STARTER_TEMPLATES = [
  {
    id: "organic-glass",
    name: "Organic Blob & Glass Card",
    desc: "640×480 bent curve + frosted glass box",
    frame: {
      name: "Frame 1",
      width: 640,
      height: 480,
      bgMode: "white",
      customBg: "#ffffff",
      clipContent: true,
    },
    shapes: () => [
      createDefaultShape("vector", {
        name: "Organic Curve",
        x: 68,
        y: 36,
        width: 506,
        height: 282,
        closed: true,
        fill: "#D4D4D8",
        fillOpacity: 85,
        fillNone: false,
        strokeNone: true,
        nodes: [
          {
            x: 112,
            y: 44,
            handleIn: { x: -45, y: 12 },
            handleOut: { x: 110, y: -16 },
            mode: "smooth",
          },
          {
            x: 545,
            y: 42,
            handleIn: { x: -95, y: 8 },
            handleOut: { x: 42, y: 58 },
            mode: "smooth",
          },
          {
            x: 465,
            y: 304,
            handleIn: { x: 76, y: -22 },
            handleOut: { x: -68, y: 18 },
            mode: "smooth",
          },
          {
            x: 248,
            y: 162,
            handleIn: { x: 64, y: 54 },
            handleOut: { x: -84, y: -32 },
            mode: "smooth",
          },
          {
            x: 74,
            y: 108,
            handleIn: { x: 14, y: 42 },
            handleOut: { x: -12, y: -44 },
            mode: "smooth",
          },
        ],
      }),
      createDefaultShape("rect", {
        name: "Glass Pill",
        x: 108,
        y: 374,
        width: 96,
        height: 24,
        rx: 12,
        fill: "#D4D4D8",
        fillOpacity: 90,
        fillNone: false,
        strokeNone: true,
      }),
      createDefaultShape("rect", {
        name: "Rectangle",
        x: 144,
        y: 224,
        width: 212,
        height: 107,
        rx: 0,
        fill: "#D9D9D9",
        fillOpacity: 20,
        fillNone: false,
        stroke: "#000000",
        strokeOpacity: 100,
        strokeNone: false,
        strokeWidth: 1,
        strokePosition: "inside",
        effects: [
          {
            id: "eff_glass_1",
            type: "glass",
            visible: true,
            lightAngle: -45,
            lightIntensity: 80,
            refraction: 80,
            depth: 20,
            dispersion: 50,
            frost: 4,
            splay: 0,
          },
        ],
      }),
    ],
  },
  {
    id: "minimal-mark",
    name: "Sky Geometric Mark",
    desc: "640×480 clean vector emblem",
    frame: {
      name: "Frame 1",
      width: 640,
      height: 480,
      bgMode: "white",
      customBg: "#ffffff",
      clipContent: true,
    },
    shapes: () => [
      createDefaultShape("rect", {
        name: "Squircle Base",
        x: 200,
        y: 120,
        width: 240,
        height: 240,
        rx: 52,
        fill: "#F0F9FF",
        fillOpacity: 100,
        fillNone: false,
        stroke: "#38BDF8",
        strokeOpacity: 100,
        strokeNone: false,
        strokeWidth: 2,
        strokePosition: "inside",
      }),
      createDefaultShape("polygon", {
        name: "Hexagon Core",
        x: 235,
        y: 155,
        width: 170,
        height: 170,
        sides: 6,
        fill: "#0EA5E9",
        fillOpacity: 100,
        fillNone: false,
        strokeNone: true,
      }),
      createDefaultShape("ellipse", {
        name: "Center Aperture",
        x: 280,
        y: 200,
        width: 80,
        height: 80,
        fill: "#FFFFFF",
        fillOpacity: 100,
        fillNone: false,
        stroke: "#0284C7",
        strokeOpacity: 100,
        strokeNone: false,
        strokeWidth: 3,
        strokePosition: "center",
      }),
    ],
  },
  {
    id: "shield-crest",
    name: "Bent Shield Crest",
    desc: "512×512 custom curved shield",
    frame: {
      name: "Crest Frame",
      width: 512,
      height: 512,
      bgMode: "checker",
      customBg: "#ffffff",
      clipContent: true,
    },
    shapes: () => [
      createDefaultShape("vector", {
        name: "Bezier Shield",
        x: 136,
        y: 86,
        width: 240,
        height: 340,
        closed: true,
        fill: "#0284C7",
        fillOpacity: 100,
        fillNone: false,
        stroke: "#38BDF8",
        strokeOpacity: 100,
        strokeNone: false,
        strokeWidth: 5,
        strokePosition: "inside",
        nodes: [
          {
            x: 256,
            y: 86,
            handleIn: { x: 0, y: 0 },
            handleOut: { x: 0, y: 0 },
            mode: "corner",
          },
          {
            x: 376,
            y: 134,
            handleIn: { x: 0, y: 0 },
            handleOut: { x: 0, y: 110 },
            mode: "smooth",
          },
          {
            x: 256,
            y: 426,
            handleIn: { x: 75, y: -35 },
            handleOut: { x: -75, y: -35 },
            mode: "corner",
          },
          {
            x: 136,
            y: 134,
            handleIn: { x: 0, y: 110 },
            handleOut: { x: 0, y: 0 },
            mode: "smooth",
          },
        ],
      }),
      createDefaultShape("star", {
        name: "Crest Star",
        x: 206,
        y: 190,
        width: 100,
        height: 100,
        points: 5,
        innerRadius: 0.45,
        fill: "#FFFFFF",
        fillOpacity: 100,
        fillNone: false,
        strokeNone: true,
      }),
    ],
  },
  {
    id: "blank-frame",
    name: "Blank Frame",
    desc: "640×480 clean artboard",
    frame: {
      name: "Frame 1",
      width: 640,
      height: 480,
      bgMode: "white",
      customBg: "#ffffff",
      clipContent: true,
    },
    shapes: () => [],
  },
];

// ============================================================================
// SMART ALIGNMENT & MAGNETIC SNAP ENGINE (FIGMA BLUE DASHED INDICATORS)
// ============================================================================

function computeSmartSnap(movingBox, frame, siblings, threshold = 6) {
  const mLeft = movingBox.x;
  const mRight = movingBox.x + movingBox.width;
  const mCenterX = movingBox.x + movingBox.width / 2;

  const mTop = movingBox.y;
  const mBottom = movingBox.y + movingBox.height;
  const mCenterY = movingBox.y + movingBox.height / 2;

  const xTargets = [
    { val: 0, yMin: 0, yMax: frame.height },
    { val: frame.width / 2, yMin: 0, yMax: frame.height },
    { val: frame.width, yMin: 0, yMax: frame.height },
  ];

  const yTargets = [
    { val: 0, xMin: 0, xMax: frame.width },
    { val: frame.height / 2, xMin: 0, xMax: frame.width },
    { val: frame.height, xMin: 0, xMax: frame.width },
  ];

  siblings.forEach((sib) => {
    if (!sib.visible) return;
    const sLeft = sib.x;
    const sRight = sib.x + sib.width;
    const sCx = sib.x + sib.width / 2;
    const sTop = sib.y;
    const sBottom = sib.y + sib.height;
    const sCy = sib.y + sib.height / 2;

    xTargets.push(
      { val: sLeft, yMin: sTop, yMax: sBottom },
      { val: sCx, yMin: sTop, yMax: sBottom },
      { val: sRight, yMin: sTop, yMax: sBottom },
    );
    yTargets.push(
      { val: sTop, xMin: sLeft, xMax: sRight },
      { val: sCy, xMin: sLeft, xMax: sRight },
      { val: sBottom, xMin: sLeft, xMax: sRight },
    );
  });

  let bestDx = null;
  let bestAbsDx = threshold + 1;
  [mLeft, mCenterX, mRight].forEach((pos) => {
    for (const xt of xTargets) {
      const diff = xt.val - pos;
      if (Math.abs(diff) <= threshold && Math.abs(diff) < bestAbsDx) {
        bestAbsDx = Math.abs(diff);
        bestDx = diff;
      }
    }
  });

  let bestDy = null;
  let bestAbsDy = threshold + 1;
  [mTop, mCenterY, mBottom].forEach((pos) => {
    for (const yt of yTargets) {
      const diff = yt.val - pos;
      if (Math.abs(diff) <= threshold && Math.abs(diff) < bestAbsDy) {
        bestAbsDy = Math.abs(diff);
        bestDy = diff;
      }
    }
  });

  const snappedX =
    bestDx !== null ? round1(movingBox.x + bestDx) : round1(movingBox.x);
  const snappedY =
    bestDy !== null ? round1(movingBox.y + bestDy) : round1(movingBox.y);

  const guides = [];
  const finalLeft = snappedX;
  const finalRight = snappedX + movingBox.width;
  const finalCx = snappedX + movingBox.width / 2;
  const finalTop = snappedY;
  const finalBottom = snappedY + movingBox.height;
  const finalCy = snappedY + movingBox.height / 2;

  const finalXs = [finalLeft, finalCx, finalRight];
  const finalYs = [finalTop, finalCy, finalBottom];

  const seenX = new Set();
  for (const xt of xTargets) {
    for (const fx of finalXs) {
      if (Math.abs(xt.val - fx) < 0.25) {
        const key = round1(xt.val);
        if (!seenX.has(key)) {
          seenX.add(key);
          guides.push({
            orientation: "vertical",
            pos: key,
            start: Math.min(xt.yMin, finalTop),
            end: Math.max(xt.yMax, finalBottom),
            markers: [
              { x: key, y: finalTop },
              { x: key, y: finalBottom },
            ],
          });
        }
      }
    }
  }

  const seenY = new Set();
  for (const yt of yTargets) {
    for (const fy of finalYs) {
      if (Math.abs(yt.val - fy) < 0.25) {
        const key = round1(yt.val);
        if (!seenY.has(key)) {
          seenY.add(key);
          guides.push({
            orientation: "horizontal",
            pos: key,
            start: Math.min(yt.xMin, finalLeft),
            end: Math.max(yt.xMax, finalRight),
            markers: [
              { x: finalLeft, y: key },
              { x: finalRight, y: key },
            ],
          });
        }
      }
    }
  }

  return { x: snappedX, y: snappedY, guides };
}

// ============================================================================
// SVG FILTER COMPILER FOR EFFECTS (GLASS, DROP SHADOW, INNER SHADOW, BLURS)
// ============================================================================

function compileShapeFilterPrimitives(shape) {
  const activeEffects = (shape.effects || []).filter((e) => e.visible);
  if (activeEffects.length === 0) return null;

  const filterId = `fx_${shape.id}`;
  const primitives = [];
  let currentIn = "SourceGraphic";

  activeEffects.forEach((eff, idx) => {
    const stepOut = `step_${idx}`;

    if (eff.type === "layer-blur") {
      const std = round2(Math.max(0.1, (eff.radius || 8) / 2));
      primitives.push({
        tag: "feGaussianBlur",
        attrs: { in: currentIn, stdDeviation: std, result: stepOut },
      });
      currentIn = stepOut;
    } else if (eff.type === "background-blur") {
      const std = round2(Math.max(0.1, (eff.radius || 12) / 2));
      primitives.push({
        tag: "feGaussianBlur",
        attrs: {
          in: "BackgroundImage",
          stdDeviation: std,
          result: `bg_${idx}`,
        },
      });
      primitives.push({
        tag: "feComposite",
        attrs: {
          in: currentIn,
          in2: `bg_${idx}`,
          operator: "over",
          result: stepOut,
        },
      });
      currentIn = stepOut;
    } else if (eff.type === "drop-shadow") {
      const std = round2(Math.max(0, (eff.blur || 12) / 2));
      const alpha = round2(clamp((eff.opacity ?? 25) / 100, 0, 1));
      primitives.push({
        tag: "feDropShadow",
        attrs: {
          in: currentIn,
          dx: round2(eff.x || 0),
          dy: round2(eff.y ?? 6),
          stdDeviation: std,
          "flood-color": eff.color || "#0F172A",
          "flood-opacity": alpha,
          result: stepOut,
        },
      });
      currentIn = stepOut;
    } else if (eff.type === "inner-shadow") {
      const std = round2(Math.max(0.1, (eff.blur || 6) / 2));
      const alpha = round2(clamp((eff.opacity ?? 50) / 100, 0, 1));
      primitives.push(
        {
          tag: "feOffset",
          attrs: {
            in: currentIn,
            dx: round2(eff.x || 0),
            dy: round2(eff.y ?? 2),
            result: `is_off_${idx}`,
          },
        },
        {
          tag: "feGaussianBlur",
          attrs: {
            in: `is_off_${idx}`,
            stdDeviation: std,
            result: `is_blur_${idx}`,
          },
        },
        {
          tag: "feComposite",
          attrs: {
            operator: "out",
            in: currentIn,
            in2: `is_blur_${idx}`,
            result: `is_inv_${idx}`,
          },
        },
        {
          tag: "feFlood",
          attrs: {
            "flood-color": eff.color || "#FFFFFF",
            "flood-opacity": alpha,
            result: `is_col_${idx}`,
          },
        },
        {
          tag: "feComposite",
          attrs: {
            operator: "in",
            in: `is_col_${idx}`,
            in2: `is_inv_${idx}`,
            result: `is_shd_${idx}`,
          },
        },
        {
          tag: "feComposite",
          attrs: {
            operator: "over",
            in: `is_shd_${idx}`,
            in2: currentIn,
            result: stepOut,
          },
        },
      );
      currentIn = stepOut;
    } else if (eff.type === "glass") {
      // Figma Glass parameters mapped to real SVG filter primitives:
      // Frost -> feGaussianBlur
      // Refraction + Depth -> feTurbulence + feDisplacementMap
      // Dispersion -> RGB channel offset feColorMatrix + feOffset
      // Light Angle + Intensity -> feSpecularLighting + feDistantLight
      // Splay -> edge bevel spread blur
      const frostStd = round2(Math.max(0.2, (eff.frost ?? 4) * 0.45));
      const dispScale = round2(
        ((eff.refraction ?? 80) / 100) * ((eff.depth ?? 20) * 0.85),
      );
      const splayFreq = round2(0.012 + ((eff.splay ?? 0) / 100) * 0.045);
      const dispShift = round2(((eff.dispersion ?? 50) / 100) * 2.4);
      const lightSpec = round2(clamp((eff.lightIntensity ?? 80) / 100, 0, 1.5));
      const azimuth = Math.round(((eff.lightAngle ?? -45) + 360) % 360);

      primitives.push(
        // 1. Frost diffusion
        {
          tag: "feGaussianBlur",
          attrs: {
            in: currentIn,
            stdDeviation: frostStd,
            result: `gl_frost_${idx}`,
          },
        },
        // 2. Organic surface field for Refraction & Splay
        {
          tag: "feTurbulence",
          attrs: {
            type: "fractalNoise",
            baseFrequency: `${splayFreq} ${splayFreq}`,
            numOctaves: 2,
            seed: 7,
            result: `gl_noise_${idx}`,
          },
        },
        // 3. Refraction displacement driven by Depth & Refraction
        {
          tag: "feDisplacementMap",
          attrs: {
            in: `gl_frost_${idx}`,
            in2: `gl_noise_${idx}`,
            scale: dispScale,
            xChannelSelector: "R",
            yChannelSelector: "G",
            result: `gl_refract_${idx}`,
          },
        },
      );

      let postDispersion = `gl_refract_${idx}`;

      // 4. Chromatic Dispersion (RGB prismatic edge split)
      if (dispShift > 0.1) {
        primitives.push(
          {
            tag: "feColorMatrix",
            attrs: {
              in: `gl_refract_${idx}`,
              type: "matrix",
              values: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
              result: `gl_r_${idx}`,
            },
          },
          {
            tag: "feOffset",
            attrs: {
              in: `gl_r_${idx}`,
              dx: round2(-dispShift),
              dy: round2(-dispShift * 0.5),
              result: `gl_r_off_${idx}`,
            },
          },
          {
            tag: "feColorMatrix",
            attrs: {
              in: `gl_refract_${idx}`,
              type: "matrix",
              values: "0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0",
              result: `gl_gb_${idx}`,
            },
          },
          {
            tag: "feOffset",
            attrs: {
              in: `gl_gb_${idx}`,
              dx: round2(dispShift),
              dy: round2(dispShift * 0.5),
              result: `gl_gb_off_${idx}`,
            },
          },
          {
            tag: "feBlend",
            attrs: {
              mode: "screen",
              in: `gl_r_off_${idx}`,
              in2: `gl_gb_off_${idx}`,
              result: `gl_prism_${idx}`,
            },
          },
        );
        postDispersion = `gl_prism_${idx}`;
      }

      // 5. Directional Specular Rim Light
      primitives.push(
        {
          tag: "feGaussianBlur",
          attrs: {
            in: "SourceAlpha",
            stdDeviation: 2.2,
            result: `gl_alpha_${idx}`,
          },
        },
        {
          tag: "feSpecularLighting",
          attrs: {
            in: `gl_alpha_${idx}`,
            surfaceScale: round2(1 + (eff.depth ?? 20) * 0.12),
            specularConstant: lightSpec,
            specularExponent: 22,
            "lighting-color": "#FFFFFF",
            result: `gl_spec_${idx}`,
          },
          children: [
            {
              tag: "feDistantLight",
              attrs: { azimuth, elevation: 48 },
            },
          ],
        },
        {
          tag: "feComposite",
          attrs: {
            in: `gl_spec_${idx}`,
            in2: "SourceAlpha",
            operator: "in",
            result: `gl_rim_${idx}`,
          },
        },
        {
          tag: "feComposite",
          attrs: {
            in: `gl_rim_${idx}`,
            in2: postDispersion,
            operator: "over",
            result: stepOut,
          },
        },
      );

      currentIn = stepOut;
    }
  });

  return {
    id: filterId,
    primitives,
  };
}

// ============================================================================
// CODE GENERATION & SYNTAX HIGHLIGHTING
// ============================================================================

function generateSVGMarkup(shapes, frame, format = "svg") {
  const visibleShapes = shapes.filter((s) => s.visible);
  const isReact = format === "react";
  const isMin = format === "minified";

  const attrName = (name) => {
    if (!isReact) return name;
    if (name === "class") return "className";
    return name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
  };

  const formatAttrs = (attrsObj) => {
    return Object.entries(attrsObj)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => `${attrName(k)}="${v}"`)
      .join(" ");
  };

  const defsLines = [];
  const bodyLines = [];

  if (frame.clipContent && visibleShapes.length > 0) {
    defsLines.push(
      `<clipPath id="frame-clip"><rect width="${frame.width}" height="${frame.height}" /></clipPath>`,
    );
  }

  // Frame background
  if (frame.bgMode === "white") {
    bodyLines.push(
      `<rect width="${frame.width}" height="${frame.height}" fill="#FFFFFF" />`,
    );
  } else if (frame.bgMode === "slate") {
    bodyLines.push(
      `<rect width="${frame.width}" height="${frame.height}" fill="#0F172A" />`,
    );
  } else if (frame.bgMode === "custom" && frame.customBg) {
    bodyLines.push(
      `<rect width="${frame.width}" height="${frame.height}" fill="${frame.customBg}" />`,
    );
  }

  visibleShapes.forEach((s) => {
    const cx = round2(s.x + s.width / 2);
    const cy = round2(s.y + s.height / 2);
    const transform =
      s.rotation && Math.abs(s.rotation) > 0.01
        ? `rotate(${round1(s.rotation)} ${cx} ${cy})`
        : undefined;

    // Compile any active SVG Filter Effects
    const compiledFilter = compileShapeFilterPrimitives(s);
    if (compiledFilter) {
      const primStrings = compiledFilter.primitives.map((p) => {
        if (p.children?.length) {
          const childStr = p.children
            .map((c) => `<${c.tag} ${formatAttrs(c.attrs)} />`)
            .join("");
          return `<${p.tag} ${formatAttrs(p.attrs)}>${childStr}</${p.tag}>`;
        }
        return `<${p.tag} ${formatAttrs(p.attrs)} />`;
      });
      defsLines.push(
        `<filter id="${compiledFilter.id}" x="-35%" y="-35%" width="170%" height="170%" color-interpolation-filters="sRGB">${primStrings.join("")}</filter>`,
      );
    }

    const dashArray =
      !s.strokeNone && s.strokeStyle === "dashed"
        ? `${Math.max(4, s.strokeWidth * 2.5)},${Math.max(4, s.strokeWidth * 2)}`
        : !s.strokeNone && s.strokeStyle === "dotted"
          ? `1,${Math.max(4, s.strokeWidth * 2)}`
          : undefined;

    const fillOp = round2((s.fillOpacity ?? 100) / 100);
    const strokeOp = round2((s.strokeOpacity ?? 100) / 100);

    // Handle Stroke Position (Inside / Center / Outside)
    const hasStroke =
      !s.strokeNone &&
      (s.strokeWidth ?? 0) > 0 &&
      s.type !== "line" &&
      s.type !== "path";
    const strokePos = s.strokePosition || "inside";
    let effectiveStrokeWidth = s.strokeNone ? undefined : round2(s.strokeWidth);
    let shapeClipAttr = undefined;

    if (hasStroke && (strokePos === "inside" || strokePos === "outside")) {
      effectiveStrokeWidth = round2(s.strokeWidth * 2);
      if (strokePos === "inside") {
        const clipId = `clip_in_${s.id}`;
        if (s.type === "rect") {
          defsLines.push(
            `<clipPath id="${clipId}"><rect x="${round2(s.x)}" y="${round2(s.y)}" width="${round2(s.width)}" height="${round2(s.height)}"${s.rx > 0 ? ` rx="${round2(Math.min(s.rx, s.width / 2, s.height / 2))}"` : ""} /></clipPath>`,
          );
        } else if (s.type === "ellipse") {
          defsLines.push(
            `<clipPath id="${clipId}"><ellipse cx="${cx}" cy="${cy}" rx="${round2(s.width / 2)}" ry="${round2(s.height / 2)}" /></clipPath>`,
          );
        } else if (s.type === "polygon") {
          defsLines.push(
            `<clipPath id="${clipId}"><polygon points="${getPolygonPoints(s.x, s.y, s.width, s.height, s.sides || 6)}" /></clipPath>`,
          );
        } else if (s.type === "star") {
          defsLines.push(
            `<clipPath id="${clipId}"><polygon points="${getStarPoints(s.x, s.y, s.width, s.height, s.points || 5, s.innerRadius || 0.45)}" /></clipPath>`,
          );
        } else if (s.type === "vector") {
          defsLines.push(
            `<clipPath id="${clipId}"><path d="${buildBezierPathD(s.nodes, s.closed !== false, s.rx || 0)}" /></clipPath>`,
          );
        }
        shapeClipAttr = `url(#${clipId})`;
      }
    }

    const common = {
      fill: s.fillNone ? "none" : s.fill,
      "fill-opacity": !s.fillNone && fillOp < 0.999 ? fillOp : undefined,
      stroke: s.strokeNone ? undefined : s.stroke,
      "stroke-opacity":
        !s.strokeNone && strokeOp < 0.999 ? strokeOp : undefined,
      "stroke-width": effectiveStrokeWidth,
      "stroke-dasharray": dashArray,
      "stroke-linecap":
        !s.strokeNone && (s.type === "line" || s.type === "path" || dashArray)
          ? s.strokeLinecap
          : undefined,
      "paint-order":
        hasStroke && strokePos === "outside" ? "stroke fill" : undefined,
      "clip-path": shapeClipAttr,
      filter: compiledFilter ? `url(#${compiledFilter.id})` : undefined,
      opacity: s.opacity < 0.999 ? round2(s.opacity) : undefined,
      transform,
    };

    switch (s.type) {
      case "rect": {
        const attrs = formatAttrs({
          x: round2(s.x),
          y: round2(s.y),
          width: round2(s.width),
          height: round2(s.height),
          rx:
            s.rx > 0
              ? round2(Math.min(s.rx, s.width / 2, s.height / 2))
              : undefined,
          ...common,
        });
        bodyLines.push(`<rect ${attrs} />`);
        break;
      }
      case "ellipse": {
        const rx = round2(s.width / 2);
        const ry = round2(s.height / 2);
        if (Math.abs(rx - ry) < 0.05) {
          bodyLines.push(
            `<circle ${formatAttrs({ cx, cy, r: rx, ...common })} />`,
          );
        } else {
          bodyLines.push(
            `<ellipse ${formatAttrs({ cx, cy, rx, ry, ...common })} />`,
          );
        }
        break;
      }
      case "line": {
        const x1 = round2(s.x);
        const y1 = s.lineDir === "bl-tr" ? round2(s.y + s.height) : round2(s.y);
        const x2 = round2(s.x + s.width);
        const y2 = s.lineDir === "bl-tr" ? round2(s.y) : round2(s.y + s.height);
        const attrs = formatAttrs({
          x1,
          y1,
          x2,
          y2,
          stroke: s.strokeNone ? s.fill : s.stroke,
          "stroke-opacity": strokeOp < 0.999 ? strokeOp : undefined,
          "stroke-width": round2(Math.max(1, s.strokeWidth)),
          "stroke-dasharray": dashArray,
          "stroke-linecap": s.strokeLinecap,
          filter: common.filter,
          opacity: common.opacity,
          transform,
        });
        bodyLines.push(`<line ${attrs} />`);
        break;
      }
      case "polygon": {
        if ((s.rx || 0) > 0) {
          const verts = getPolygonVertices(
            s.x,
            s.y,
            s.width,
            s.height,
            s.sides || 6,
          ).map((p) => ({
            ...p,
            handleIn: { x: 0, y: 0 },
            handleOut: { x: 0, y: 0 },
            mode: "corner",
          }));
          bodyLines.push(
            `<path ${formatAttrs({ d: buildBezierPathD(verts, true, s.rx), ...common })} />`,
          );
        } else {
          const pts = getPolygonPoints(
            s.x,
            s.y,
            s.width,
            s.height,
            s.sides || 6,
          );
          bodyLines.push(
            `<polygon ${formatAttrs({ points: pts, ...common })} />`,
          );
        }
        break;
      }
      case "star": {
        const pts = getStarPoints(
          s.x,
          s.y,
          s.width,
          s.height,
          s.points || 5,
          s.innerRadius || 0.45,
        );
        bodyLines.push(
          `<polygon ${formatAttrs({ points: pts, ...common })} />`,
        );
        break;
      }
      case "vector": {
        const d = buildBezierPathD(s.nodes, s.closed !== false, s.rx || 0);
        bodyLines.push(`<path ${formatAttrs({ d, ...common })} />`);
        break;
      }
      case "path": {
        const d = getSmoothPathD(s.x, s.y, s.width, s.height, s.normPoints);
        bodyLines.push(`<path ${formatAttrs({ d, ...common })} />`);
        break;
      }
      case "text": {
        const attrs = formatAttrs({
          x: round2(s.x),
          y: round2(s.y + s.height * 0.78),
          "font-family": "Inter, system-ui, sans-serif",
          "font-size": round2(s.fontSize || 28),
          "font-weight": s.fontWeight || "700",
          ...common,
        });
        const escaped = (s.text || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        bodyLines.push(`<text ${attrs}>${escaped}</text>`);
        break;
      }
      default:
        break;
    }
  });

  const clipAttr = isReact ? "clipPath" : "clip-path";
  const hasDefs = defsLines.length > 0;
  const useFrameClip = frame.clipContent && visibleShapes.length > 0;

  if (isMin) {
    const rootAttrs = `xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}" width="${frame.width}" height="${frame.height}"`;
    const defsPart = hasDefs ? `<defs>${defsLines.join("")}</defs>` : "";
    const contentPart = useFrameClip
      ? `<g ${clipAttr}="url(#frame-clip)">${bodyLines.join("")}</g>`
      : bodyLines.join("");
    return `<svg ${rootAttrs}>${defsPart}${contentPart}</svg>`;
  }

  if (isReact) {
    const defsBlock = hasDefs
      ? `      <defs>\n${defsLines.map((l) => `        ${l}`).join("\n")}\n      </defs>\n`
      : "";
    const innerBlock = useFrameClip
      ? `      <g clipPath="url(#frame-clip)">\n${bodyLines
          .map((l) => `        ${l}`)
          .join("\n")}\n      </g>\n`
      : bodyLines.length
        ? bodyLines.map((l) => `      ${l}`).join("\n") + "\n"
        : "";
    return `export function VectorGraphic(props) {\n  return (\n    <svg\n      xmlns="http://www.w3.org/2000/svg"\n      viewBox="0 0 ${frame.width} ${frame.height}"\n      width={${frame.width}}\n      height={${frame.height}}\n      {...props}\n    >\n${defsBlock}${innerBlock}    </svg>\n  );\n}`;
  }

  const defsBlock = hasDefs
    ? `  <defs>\n${defsLines.map((l) => `    ${l}`).join("\n")}\n  </defs>\n`
    : "";
  const innerBlock = useFrameClip
    ? `  <g clip-path="url(#frame-clip)">\n${bodyLines
        .map((l) => `    ${l}`)
        .join("\n")}\n  </g>\n`
    : bodyLines.length
      ? bodyLines.map((l) => `  ${l}`).join("\n") + "\n"
      : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}" width="${frame.width}" height="${frame.height}">\n${defsBlock}${innerBlock}</svg>`;
}

function HighlightedCode({ code }) {
  const tokens = useMemo(() => {
    const regex =
      /(<\/?[a-zA-Z0-9-]+|\s[a-zA-Z0-9-]+(?==)|"[^"]*"|\{[^}]*\}|\/?>)/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(code)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "plain", text: code.slice(lastIndex, match.index) });
      }
      const val = match[0];
      if (val.startsWith("<") || val === ">" || val === "/>") {
        parts.push({ type: "tag", text: val });
      } else if (val.startsWith('"')) {
        parts.push({ type: "string", text: val });
      } else if (val.startsWith("{")) {
        parts.push({ type: "expr", text: val });
      } else {
        parts.push({ type: "attr", text: val });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < code.length) {
      parts.push({ type: "plain", text: code.slice(lastIndex) });
    }
    return parts;
  }, [code]);

  return (
    <pre className="font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all select-all">
      {tokens.map((tok, i) => {
        if (tok.type === "tag") {
          return (
            <span key={i} className="text-sky-400 font-medium">
              {tok.text}
            </span>
          );
        }
        if (tok.type === "attr") {
          return (
            <span key={i} className="text-indigo-300">
              {tok.text}
            </span>
          );
        }
        if (tok.type === "string") {
          return (
            <span key={i} className="text-emerald-300">
              {tok.text}
            </span>
          );
        }
        if (tok.type === "expr") {
          return (
            <span key={i} className="text-amber-300">
              {tok.text}
            </span>
          );
        }
        return (
          <span key={i} className="text-slate-300">
            {tok.text}
          </span>
        );
      })}
    </pre>
  );
}

// ============================================================================
// SVG PARSER FOR IMPORT MODAL
// ============================================================================

function parseImportedSVG(svgText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, "image/svg+xml");
  const parserError = doc.querySelector("parsererror");
  if (parserError) {
    throw new Error("Invalid XML/SVG syntax. Check closing tags and quotes.");
  }
  const svgEl = doc.querySelector("svg");
  if (!svgEl) {
    throw new Error("No <svg> root element found.");
  }

  let width = 640;
  let height = 480;
  const viewBox = svgEl.getAttribute("viewBox");
  if (viewBox) {
    const parts = viewBox
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  } else {
    const wAttr = parseFloat(svgEl.getAttribute("width"));
    const hAttr = parseFloat(svgEl.getAttribute("height"));
    if (wAttr > 0) width = wAttr;
    if (hAttr > 0) height = hAttr;
  }

  const parsedShapes = [];
  const elements = svgEl.querySelectorAll(
    "rect, circle, ellipse, line, polygon, text",
  );

  elements.forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    const fillAttr = el.getAttribute("fill");
    const strokeAttr = el.getAttribute("stroke");
    const strokeWidthAttr = parseFloat(el.getAttribute("stroke-width"));
    const opacityAttr = parseFloat(el.getAttribute("opacity"));

    const fillNone = fillAttr === "none";
    const fill =
      fillAttr && fillAttr !== "none" ? normalizeHex(fillAttr) : "#0EA5E9";
    const strokeNone = !strokeAttr || strokeAttr === "none";
    const stroke =
      strokeAttr && strokeAttr !== "none"
        ? normalizeHex(strokeAttr)
        : "#0F172A";
    const strokeWidth = !isNaN(strokeWidthAttr) ? strokeWidthAttr : 2;
    const opacity = !isNaN(opacityAttr) ? clamp(opacityAttr, 0, 1) : 1;

    if (tag === "rect") {
      const x = parseFloat(el.getAttribute("x")) || 0;
      const y = parseFloat(el.getAttribute("y")) || 0;
      const w = parseFloat(el.getAttribute("width")) || 50;
      const h = parseFloat(el.getAttribute("height")) || 50;
      const rx = parseFloat(el.getAttribute("rx")) || 0;
      parsedShapes.push(
        createDefaultShape("rect", {
          name: `Rectangle ${idx + 1}`,
          x,
          y,
          width: Math.max(2, w),
          height: Math.max(2, h),
          rx,
          fill,
          fillNone,
          stroke,
          strokeNone,
          strokeWidth,
          opacity,
        }),
      );
    } else if (tag === "circle") {
      const cx = parseFloat(el.getAttribute("cx")) || 50;
      const cy = parseFloat(el.getAttribute("cy")) || 50;
      const r = parseFloat(el.getAttribute("r")) || 25;
      parsedShapes.push(
        createDefaultShape("ellipse", {
          name: `Circle ${idx + 1}`,
          x: cx - r,
          y: cy - r,
          width: Math.max(2, r * 2),
          height: Math.max(2, r * 2),
          fill,
          fillNone,
          stroke,
          strokeNone,
          strokeWidth,
          opacity,
        }),
      );
    } else if (tag === "ellipse") {
      const cx = parseFloat(el.getAttribute("cx")) || 50;
      const cy = parseFloat(el.getAttribute("cy")) || 50;
      const rx = parseFloat(el.getAttribute("rx")) || 30;
      const ry = parseFloat(el.getAttribute("ry")) || 20;
      parsedShapes.push(
        createDefaultShape("ellipse", {
          name: `Ellipse ${idx + 1}`,
          x: cx - rx,
          y: cy - ry,
          width: Math.max(2, rx * 2),
          height: Math.max(2, ry * 2),
          fill,
          fillNone,
          stroke,
          strokeNone,
          strokeWidth,
          opacity,
        }),
      );
    } else if (tag === "line") {
      const x1 = parseFloat(el.getAttribute("x1")) || 0;
      const y1 = parseFloat(el.getAttribute("y1")) || 0;
      const x2 = parseFloat(el.getAttribute("x2")) || 50;
      const y2 = parseFloat(el.getAttribute("y2")) || 50;
      const minX = Math.min(x1, x2);
      const minY = Math.min(y1, y2);
      const w = Math.max(2, Math.abs(x2 - x1));
      const h = Math.max(2, Math.abs(y2 - y1));
      const lineDir =
        (x1 <= x2 && y1 > y2) || (x1 > x2 && y1 <= y2) ? "bl-tr" : "tl-br";
      parsedShapes.push(
        createDefaultShape("line", {
          name: `Line ${idx + 1}`,
          x: minX,
          y: minY,
          width: w,
          height: h,
          lineDir,
          fillNone: true,
          stroke: strokeNone ? "#0EA5E9" : stroke,
          strokeNone: false,
          strokeWidth: Math.max(1, strokeWidth),
          opacity,
        }),
      );
    } else if (tag === "polygon") {
      const ptsRaw = (el.getAttribute("points") || "").trim();
      const nums = ptsRaw.split(/[\s,]+/).map(Number);
      const xs = [];
      const ys = [];
      for (let i = 0; i < nums.length - 1; i += 2) {
        if (!isNaN(nums[i]) && !isNaN(nums[i + 1])) {
          xs.push(nums[i]);
          ys.push(nums[i + 1]);
        }
      }
      if (xs.length >= 3) {
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        parsedShapes.push(
          createDefaultShape("polygon", {
            name: `Polygon ${idx + 1}`,
            x: minX,
            y: minY,
            width: Math.max(4, maxX - minX),
            height: Math.max(4, maxY - minY),
            sides: clamp(xs.length, 3, 12),
            fill,
            fillNone,
            stroke,
            strokeNone,
            strokeWidth,
            opacity,
          }),
        );
      }
    } else if (tag === "text") {
      const x = parseFloat(el.getAttribute("x")) || 20;
      const y = parseFloat(el.getAttribute("y")) || 50;
      const fontSize = parseFloat(el.getAttribute("font-size")) || 28;
      const content = el.textContent || "Text";
      const estWidth = Math.max(40, content.length * fontSize * 0.58);
      const estHeight = Math.max(20, fontSize * 1.2);
      parsedShapes.push(
        createDefaultShape("text", {
          name: `Text ${idx + 1}`,
          x,
          y: Math.max(0, y - estHeight * 0.78),
          width: estWidth,
          height: estHeight,
          text: content,
          fontSize,
          fill: fillNone ? "#0F172A" : fill,
          fillNone: false,
          stroke,
          strokeNone,
          strokeWidth,
          opacity,
        }),
      );
    }
  });

  return { width, height, shapes: parsedShapes };
}

// ============================================================================
// MAIN STUDIO COMPONENT
// ============================================================================

function VectorForgeEditor({ isActive, onOpenPrototype }) {
  // Frame & Canvas Viewport State
  const [frame, setFrame] = useState({
    name: "Frame 1",
    width: 640,
    height: 480,
    bgMode: "white", // 'checker' | 'white' | 'slate' | 'custom'
    customBg: "#FFFFFF",
    clipContent: true,
  });
  const [frameSelected, setFrameSelected] = useState(false);

  // Infinite Canvas Pan & Zoom
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);

  // Snapping & Grid
  const [snapGuidesEnabled, setSnapGuidesEnabled] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [gridSize] = useState(16);

  // History & Shapes State (Starts with Organic Blob & Frosted Glass Card preset)
  const initialShapes = useMemo(() => STARTER_TEMPLATES[0].shapes(), []);
  const [history, setHistory] = useState([initialShapes]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const shapes = history[historyIndex] || [];

  // Selection, Active Tool & Direct Node / Bend State
  const [activeTool, setActiveTool] = useState("select"); // 'select' | 'node' | 'bend' | 'frame' | 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'path' | 'text'
  const [lastShapeTool, setLastShapeTool] = useState("rect");
  const [shapesMenuOpen, setShapesMenuOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(
    () => initialShapes[2]?.id || null,
  );
  const [selectedNodeIdx, setSelectedNodeIdx] = useState(null);
  const [hoveredSegment, setHoveredSegment] = useState(null); // { shapeId, segIdx, point }
  const [aspectLocked, setAspectLocked] = useState(false);

  // Layer Renaming & Drag Reorder
  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState("");
  const [dragLayerId, setDragLayerId] = useState(null);

  // Smart Alignment Guides & Live Dimension Pill
  const [activeGuides, setActiveGuides] = useState([]);
  const [liveHud, setLiveHud] = useState(null); // { x, y, text }

  // Sidebars, Floating Glass Popover & Export
  const [leftTab, setLeftTab] = useState("layers"); // 'layers' | 'templates'
  const [devModeOpen, setDevModeOpen] = useState(false);
  const [codeFormat, setCodeFormat] = useState("svg"); // 'svg' | 'react' | 'minified'
  const [activeEffectId, setActiveEffectId] = useState("eff_glass_1");
  const [exportScale, setExportScale] = useState(1);
  const [exportExt, setExportExt] = useState("SVG"); // 'SVG' | 'JSX' | 'PNG'
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);

  // Import Modal & Toast
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importInput, setImportInput] = useState("");
  const [importError, setImportError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  // Pointer Interaction Refs
  const viewportRef = useRef(null);
  const svgRef = useRef(null);
  const lightDialRef = useRef(null);
  const interactionRef = useRef(null);
  const [draftShape, setDraftShape] = useState(null);
  const [draftFrame, setDraftFrame] = useState(null);

  const selectedShape = useMemo(
    () => shapes.find((s) => s.id === selectedId) || null,
    [shapes, selectedId],
  );

  const activeEffect = useMemo(() => {
    if (!selectedShape || !selectedShape.effects) return null;
    return selectedShape.effects.find((e) => e.id === activeEffectId) || null;
  }, [selectedShape, activeEffectId]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(""), 2300);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // History Updaters
  const commitShapes = useCallback(
    (updater) => {
      setHistory((prev) => {
        const current = prev[historyIndex] || [];
        const next = typeof updater === "function" ? updater(current) : updater;
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, next];
      });
      setHistoryIndex((idx) => idx + 1);
    },
    [historyIndex],
  );

  const replaceCurrentShapes = useCallback(
    (updater) => {
      setHistory((prev) => {
        const current = prev[historyIndex] || [];
        const next = typeof updater === "function" ? updater(current) : updater;
        const copy = [...prev];
        copy[historyIndex] = next;
        return copy;
      });
    },
    [historyIndex],
  );

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex((i) => i - 1);
      setSelectedNodeIdx(null);
      showToast("Undid last change");
    }
  }, [historyIndex, showToast]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex((i) => i + 1);
      setSelectedNodeIdx(null);
      showToast("Redid change");
    }
  }, [historyIndex, history.length, showToast]);

  const updateSelectedShape = useCallback(
    (patch, commit = true) => {
      if (!selectedId) return;
      const fn = (list) =>
        list.map((s) => {
          if (s.id !== selectedId) return s;
          let updated = { ...s, ...patch };
          if (
            s.type === "vector" &&
            s.nodes?.length &&
            !patch.nodes &&
            (patch.x !== undefined ||
              patch.y !== undefined ||
              patch.width !== undefined ||
              patch.height !== undefined)
          ) {
            const oldBox = { x: s.x, y: s.y, width: s.width, height: s.height };
            const newBox = {
              x: patch.x !== undefined ? patch.x : s.x,
              y: patch.y !== undefined ? patch.y : s.y,
              width: patch.width !== undefined ? patch.width : s.width,
              height: patch.height !== undefined ? patch.height : s.height,
            };
            updated.nodes = transformShapeNodes(s.nodes, oldBox, newBox);
          }
          return updated;
        });
      if (commit) commitShapes(fn);
      else replaceCurrentShapes(fn);
    },
    [selectedId, commitShapes, replaceCurrentShapes],
  );

  // Update a specific effect on the selected shape
  const updateEffect = useCallback(
    (effectId, patch, commit = true) => {
      if (!selectedShape) return;
      const nextEffects = (selectedShape.effects || []).map((eff) =>
        eff.id === effectId ? { ...eff, ...patch } : eff,
      );
      updateSelectedShape({ effects: nextEffects }, commit);
    },
    [selectedShape, updateSelectedShape],
  );

  // Convert primitive to vector & activate Direct Node (`A`) or Bend (`B`) mode
  const activateVectorMode = useCallback(
    (mode = "node", targetShape = selectedShape) => {
      if (!targetShape) {
        setActiveTool(mode);
        return;
      }
      if (targetShape.locked) {
        showToast("Unlock layer first to reshape");
        return;
      }
      if (targetShape.type === "text") {
        showToast("Text layers cannot be reshaped into vector nodes");
        return;
      }
      if (targetShape.type !== "vector") {
        const converted = convertShapeToVector(targetShape);
        commitShapes((prev) =>
          prev.map((s) => (s.id === targetShape.id ? converted : s)),
        );
        showToast(
          mode === "bend"
            ? "Converted to vector — drag any edge to bend"
            : "Converted to vector nodes",
        );
      }
      setSelectedId(targetShape.id);
      setFrameSelected(false);
      if (mode === "node") setSelectedNodeIdx(0);
      setActiveTool(mode);
    },
    [selectedShape, commitShapes, showToast],
  );

  // Node Editing Helpers
  const toggleNodeMode = useCallback(
    (idx) => {
      if (!selectedShape || selectedShape.type !== "vector") return;
      const nodes = [...selectedShape.nodes];
      const n = nodes[idx];
      if (!n) return;
      const prev = nodes[(idx - 1 + nodes.length) % nodes.length];
      const next = nodes[(idx + 1) % nodes.length];

      if (n.mode === "smooth") {
        nodes[idx] = {
          ...n,
          mode: "corner",
          handleIn: { x: 0, y: 0 },
          handleOut: { x: 0, y: 0 },
        };
      } else {
        const tx = ((next?.x ?? n.x + 30) - (prev?.x ?? n.x - 30)) * 0.24;
        const ty = ((next?.y ?? n.y) - (prev?.y ?? n.y)) * 0.24;
        nodes[idx] = {
          ...n,
          mode: "smooth",
          handleIn: { x: round2(-tx), y: round2(-ty) },
          handleOut: { x: round2(tx), y: round2(ty) },
        };
      }
      const bounds = computeNodesBounds(nodes);
      updateSelectedShape({ nodes, ...bounds }, true);
    },
    [selectedShape, updateSelectedShape],
  );

  const insertMidpointNode = useCallback(
    (edgeIdx) => {
      if (!selectedShape || selectedShape.type !== "vector") return;
      const nodes = [...selectedShape.nodes];
      const a = nodes[edgeIdx];
      const b = nodes[(edgeIdx + 1) % nodes.length];
      if (!a || !b) return;
      const mid = evalCubicBezier(a, b, 0.5);
      nodes.splice(edgeIdx + 1, 0, {
        x: mid.x,
        y: mid.y,
        handleIn: { x: 0, y: 0 },
        handleOut: { x: 0, y: 0 },
        mode: "corner",
      });
      const bounds = computeNodesBounds(nodes);
      updateSelectedShape({ nodes, ...bounds }, true);
      setSelectedNodeIdx(edgeIdx + 1);
      showToast("Added anchor vertex");
    },
    [selectedShape, updateSelectedShape, showToast],
  );

  const smoothAllNodes = useCallback(() => {
    if (!selectedShape || selectedShape.type !== "vector") return;
    const orig = selectedShape.nodes;
    const nextNodes = orig.map((n, idx) => {
      const prev = orig[(idx - 1 + orig.length) % orig.length];
      const next = orig[(idx + 1) % orig.length];
      const tx = ((next?.x ?? n.x + 25) - (prev?.x ?? n.x - 25)) * 0.25;
      const ty = ((next?.y ?? n.y) - (prev?.y ?? n.y)) * 0.25;
      return {
        ...n,
        mode: "smooth",
        handleIn: { x: round2(-tx), y: round2(-ty) },
        handleOut: { x: round2(tx), y: round2(ty) },
      };
    });
    const bounds = computeNodesBounds(nextNodes);
    updateSelectedShape({ nodes: nextNodes, ...bounds }, true);
    showToast("Smoothed all vector nodes");
  }, [selectedShape, updateSelectedShape, showToast]);

  const sharpenAllNodes = useCallback(() => {
    if (!selectedShape || selectedShape.type !== "vector") return;
    const nextNodes = selectedShape.nodes.map((n) => ({
      ...n,
      mode: "corner",
      handleIn: { x: 0, y: 0 },
      handleOut: { x: 0, y: 0 },
    }));
    const bounds = computeNodesBounds(nextNodes);
    updateSelectedShape({ nodes: nextNodes, ...bounds }, true);
    showToast("Converted all nodes to sharp corners");
  }, [selectedShape, updateSelectedShape, showToast]);

  const deleteSelectedNode = useCallback(() => {
    if (
      !selectedShape ||
      selectedShape.type !== "vector" ||
      selectedNodeIdx === null
    ) {
      return;
    }
    const minNodes = selectedShape.closed !== false ? 3 : 2;
    if (selectedShape.nodes.length <= minNodes) {
      showToast(`Minimum ${minNodes} vertices required`);
      return;
    }
    const nextNodes = selectedShape.nodes.filter(
      (_, i) => i !== selectedNodeIdx,
    );
    const bounds = computeNodesBounds(nextNodes);
    updateSelectedShape({ nodes: nextNodes, ...bounds }, true);
    setSelectedNodeIdx(Math.max(0, selectedNodeIdx - 1));
    showToast("Deleted vertex");
  }, [selectedShape, selectedNodeIdx, updateSelectedShape, showToast]);

  const duplicateShape = useCallback(
    (id) => {
      const target = shapes.find((s) => s.id === id);
      if (!target) return;
      const dx = 18;
      const dy = 18;
      const clone = {
        ...target,
        id: uid(),
        name: `${target.name} Copy`,
        x: round1(target.x + dx),
        y: round1(target.y + dy),
        effects: (target.effects || []).map((e) => ({ ...e, id: uid() })),
        nodes:
          target.type === "vector" && target.nodes
            ? target.nodes.map((n) => ({
                ...n,
                x: round2(n.x + dx),
                y: round2(n.y + dy),
              }))
            : target.nodes,
      };
      commitShapes((prev) => [...prev, clone]);
      setSelectedId(clone.id);
      setFrameSelected(false);
      showToast(`Duplicated "${target.name}"`);
    },
    [shapes, commitShapes, showToast],
  );

  const deleteShape = useCallback(
    (id) => {
      const target = shapes.find((s) => s.id === id);
      if (!target) return;
      commitShapes((prev) => prev.filter((s) => s.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
        setSelectedNodeIdx(null);
        if (activeTool === "node" || activeTool === "bend")
          setActiveTool("select");
      }
      showToast(`Deleted "${target.name}"`);
    },
    [shapes, selectedId, activeTool, commitShapes, showToast],
  );

  const moveLayer = useCallback(
    (id, direction) => {
      const idx = shapes.findIndex((s) => s.id === id);
      if (idx === -1) return;
      const targetIdx = direction === "up" ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= shapes.length) return;
      commitShapes((prev) => {
        const next = [...prev];
        const [item] = next.splice(idx, 1);
        next.splice(targetIdx, 0, item);
        return next;
      });
    },
    [shapes, commitShapes],
  );

  const reorderLayerByDrag = useCallback(
    (sourceId, targetId) => {
      if (!sourceId || !targetId || sourceId === targetId) return;
      commitShapes((prev) => {
        const srcIdx = prev.findIndex((s) => s.id === sourceId);
        const tgtIdx = prev.findIndex((s) => s.id === targetId);
        if (srcIdx === -1 || tgtIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(srcIdx, 1);
        next.splice(tgtIdx, 0, moved);
        return next;
      });
    },
    [commitShapes],
  );

  const alignSelected = useCallback(
    (mode) => {
      if (!selectedShape || selectedShape.locked) return;
      let { x, y, width, height } = selectedShape;
      if (mode === "left") x = 0;
      if (mode === "centerH") x = round1((frame.width - width) / 2);
      if (mode === "right") x = round1(frame.width - width);
      if (mode === "top") y = 0;
      if (mode === "centerV") y = round1((frame.height - height) / 2);
      if (mode === "bottom") y = round1(frame.height - height);
      updateSelectedShape({ x, y }, true);
    },
    [selectedShape, frame, updateSelectedShape],
  );

  const flipSelected = useCallback(
    (axis) => {
      if (!selectedShape || selectedShape.locked) return;
      if (selectedShape.type === "vector" && selectedShape.nodes?.length) {
        const flippedNodes = flipShapeNodes(
          selectedShape.nodes,
          selectedShape,
          axis,
        );
        const bounds = computeNodesBounds(flippedNodes);
        updateSelectedShape({ nodes: flippedNodes, ...bounds }, true);
      } else if (selectedShape.type === "line") {
        updateSelectedShape(
          { lineDir: selectedShape.lineDir === "bl-tr" ? "tl-br" : "bl-tr" },
          true,
        );
      } else {
        updateSelectedShape(
          { rotation: round1(((selectedShape.rotation || 0) + 180) % 360) },
          true,
        );
      }
      showToast(axis === "h" ? "Flipped horizontally" : "Flipped vertically");
    },
    [selectedShape, updateSelectedShape, showToast],
  );

  // Live Generated SVG Code
  const generatedCode = useMemo(
    () => generateSVGMarkup(shapes, frame, codeFormat),
    [shapes, frame, codeFormat],
  );

  const rawSVGCode = useMemo(
    () => generateSVGMarkup(shapes, frame, "svg"),
    [shapes, frame],
  );

  const reactJSXCode = useMemo(
    () => generateSVGMarkup(shapes, frame, "react"),
    [shapes, frame],
  );

  const handleCopyCode = useCallback(
    async (textToCopy = rawSVGCode, label = "SVG code") => {
      try {
        await navigator.clipboard.writeText(textToCopy);
        showToast(`Copied ${label} to clipboard`);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = textToCopy;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast(`Copied ${label} to clipboard`);
      }
    },
    [rawSVGCode, showToast],
  );

  const handleExportAsset = useCallback(
    (ext = exportExt, scale = exportScale) => {
      const slug = (selectedShape ? selectedShape.name : frame.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");

      if (ext === "JSX") {
        const blob = new Blob([reactJSXCode], {
          type: "text/javascript;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${slug || "VectorGraphic"}.jsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(`Exported ${slug}.jsx`);
        return;
      }

      if (ext === "PNG") {
        const svgBlob = new Blob([rawSVGCode], {
          type: "image/svg+xml;charset=utf-8",
        });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(frame.width * scale);
          canvas.height = Math.round(frame.height * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          canvas.toBlob((pngBlob) => {
            if (!pngBlob) return;
            const pngUrl = URL.createObjectURL(pngBlob);
            const a = document.createElement("a");
            a.href = pngUrl;
            a.download = `${slug || "vectorforge"}@${scale}x.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(pngUrl);
            showToast(`Exported ${slug}@${scale}x.png`);
          }, "image/png");
        };
        img.src = url;
        return;
      }

      // Default: Clean SVG
      const blob = new Blob([rawSVGCode], {
        type: "image/svg+xml;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug || "vectorforge"}-${frame.width}x${frame.height}.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Exported ${slug}.svg`);
    },
    [
      exportExt,
      exportScale,
      selectedShape,
      frame,
      reactJSXCode,
      rawSVGCode,
      showToast,
    ],
  );

  // ============================================================================
  // KEYBOARD SHORTCUTS & SPACEBAR PAN
  // ============================================================================

  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e) => {
      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if (e.key === "Escape") {
        setShapesMenuOpen(false);
        if (activeTool === "node" || activeTool === "bend") {
          setActiveTool("select");
          setSelectedNodeIdx(null);
          setHoveredSegment(null);
        } else {
          setSelectedId(null);
          setFrameSelected(false);
          setActiveEffectId(null);
        }
        return;
      }

      const isMod = e.metaKey || e.ctrlKey;

      if (isMod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (isMod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (isMod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        if (selectedId) duplicateShape(selectedId);
        return;
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        if (
          activeTool === "node" &&
          selectedShape?.type === "vector" &&
          selectedNodeIdx !== null
        ) {
          e.preventDefault();
          deleteSelectedNode();
          return;
        }
        if (selectedId) {
          e.preventDefault();
          deleteShape(selectedId);
          return;
        }
      }

      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        const step = e.shiftKey ? 10 : 1;
        const dx =
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy =
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;

        if (
          activeTool === "node" &&
          selectedShape?.type === "vector" &&
          selectedNodeIdx !== null &&
          !selectedShape.locked
        ) {
          e.preventDefault();
          const nextNodes = selectedShape.nodes.map((n, idx) =>
            idx === selectedNodeIdx
              ? { ...n, x: round1(n.x + dx), y: round1(n.y + dy) }
              : n,
          );
          const bounds = computeNodesBounds(nextNodes);
          updateSelectedShape({ nodes: nextNodes, ...bounds }, true);
          return;
        }

        if (selectedShape && !selectedShape.locked) {
          e.preventDefault();
          updateSelectedShape(
            {
              x: round1(selectedShape.x + dx),
              y: round1(selectedShape.y + dy),
            },
            true,
          );
          return;
        }
      }

      if (!isMod) {
        const k = e.key.toLowerCase();
        if (k === "a") {
          e.preventDefault();
          activateVectorMode("node", selectedShape);
          return;
        }
        if (k === "b") {
          e.preventDefault();
          activateVectorMode("bend", selectedShape);
          return;
        }
        const keyMap = {
          v: "select",
          f: "frame",
          r: "rect",
          o: "ellipse",
          l: "line",
          p: "polygon",
          s: "star",
          n: "path",
          t: "text",
        };
        if (keyMap[k]) {
          e.preventDefault();
          const chosen = keyMap[k];
          if (["rect", "ellipse", "line", "polygon", "star"].includes(chosen)) {
            setLastShapeTool(chosen);
          }
          setActiveTool(chosen);
          setSelectedNodeIdx(null);
          setHoveredSegment(null);
        }
      }
    };

    const onKeyUp = (e) => {
      if (e.code === "Space") {
        setSpacePressed(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    activeTool,
    undo,
    redo,
    selectedId,
    selectedShape,
    selectedNodeIdx,
    duplicateShape,
    deleteShape,
    deleteSelectedNode,
    updateSelectedShape,
    activateVectorMode,
    isActive,
  ]);

  // ============================================================================
  // COORDINATE MAPPING & POINTER INTERACTIONS (INCLUDING BEND TOOL `B`)
  // ============================================================================

  const getFrameCoords = useCallback(
    (clientX, clientY, ignoreGridSnap = false) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const scaleX = frame.width / rect.width;
      const scaleY = frame.height / rect.height;
      let x = (clientX - rect.left) * scaleX;
      let y = (clientY - rect.top) * scaleY;
      if (snapToGrid && !ignoreGridSnap) {
        x = Math.round(x / gridSize) * gridSize;
        y = Math.round(y / gridSize) * gridSize;
      } else {
        x = round1(x);
        y = round1(y);
      }
      return { x, y };
    },
    [frame, snapToGrid, gridSize],
  );

  const handleViewportWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => clamp(round2(z + delta), 0.25, 2.5));
    }
  };

  const handleViewportPointerDown = (e) => {
    setShapesMenuOpen(false);
    if (spacePressed || e.button === 1) {
      e.preventDefault();
      interactionRef.current = {
        mode: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      return;
    }

    if (e.target === viewportRef.current) {
      setSelectedId(null);
      setFrameSelected(false);
      setSelectedNodeIdx(null);
      if (activeTool === "node" || activeTool === "bend")
        setActiveTool("select");
    }
  };

  const handleFramePointerDown = (e) => {
    setShapesMenuOpen(false);
    if (spacePressed || e.button === 1) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;

    const pt = getFrameCoords(e.clientX, e.clientY);

    // If Bend Tool (`B`) is active and user clicks near a segment of the selected vector shape
    if (
      activeTool === "bend" &&
      selectedShape?.type === "vector" &&
      !selectedShape.locked
    ) {
      const hit = findClosestSegment(
        selectedShape.nodes,
        selectedShape.closed !== false,
        pt.x,
        pt.y,
        18 / zoom,
      );
      if (hit) {
        interactionRef.current = {
          mode: "bend-segment",
          shapeId: selectedShape.id,
          segIdx: hit.segIdx,
          t: clamp(hit.t, 0.15, 0.85),
          startX: pt.x,
          startY: pt.y,
          origNodes: JSON.parse(JSON.stringify(selectedShape.nodes)),
          snapshotShapes: shapes,
        };
        return;
      }
      setActiveTool("select");
      return;
    }

    if (activeTool === "select") {
      setSelectedId(null);
      setFrameSelected(false);
      setSelectedNodeIdx(null);
      return;
    }

    if (activeTool === "node") {
      setActiveTool("select");
      setSelectedNodeIdx(null);
      return;
    }

    if (activeTool === "frame") {
      interactionRef.current = {
        mode: "draw-frame",
        startX: pt.x,
        startY: pt.y,
      };
      setDraftFrame({ x: pt.x, y: pt.y, width: 1, height: 1 });
      return;
    }

    const countOfType = shapes.filter((s) => s.type === activeTool).length + 1;
    const labelMap = {
      rect: "Rectangle",
      ellipse: "Ellipse",
      line: "Line",
      polygon: "Polygon",
      star: "Star",
      path: "Pen Path",
      text: "Text",
    };

    if (activeTool === "text") {
      const newText = createDefaultShape("text", {
        name: `${labelMap.text} ${countOfType}`,
        x: pt.x,
        y: Math.max(0, pt.y - 16),
        width: 190,
        height: 38,
        text: "Re-Design",
        fontSize: 30,
      });
      commitShapes((prev) => [...prev, newText]);
      setSelectedId(newText.id);
      setFrameSelected(false);
      setActiveTool("select");
      return;
    }

    const newDraft = createDefaultShape(activeTool, {
      name: `${labelMap[activeTool]} ${countOfType}`,
      x: pt.x,
      y: pt.y,
      width: 1,
      height: 1,
    });

    interactionRef.current = {
      mode: "create",
      startX: pt.x,
      startY: pt.y,
      rawPoints: [{ x: pt.x, y: pt.y }],
      snapshotShapes: shapes,
    };
    setDraftShape(newDraft);
  };

  const handleShapePointerDown = (e, shape) => {
    setShapesMenuOpen(false);
    if (spacePressed || e.button === 1) return;
    if (
      activeTool !== "select" &&
      activeTool !== "node" &&
      activeTool !== "bend"
    )
      return;
    e.stopPropagation();

    setFrameSelected(false);
    setSelectedId(shape.id);

    if (activeTool === "bend") {
      if (shape.locked || shape.type === "text") return;
      const pt = getFrameCoords(e.clientX, e.clientY, true);
      let workingShape = shape;
      let workingShapes = shapes;
      if (shape.type !== "vector") {
        workingShape = convertShapeToVector(shape);
        workingShapes = shapes.map((s) =>
          s.id === shape.id ? workingShape : s,
        );
        replaceCurrentShapes(workingShapes);
      }
      const hit = findClosestSegment(
        workingShape.nodes,
        workingShape.closed !== false,
        pt.x,
        pt.y,
        24 / zoom,
      );
      if (hit) {
        interactionRef.current = {
          mode: "bend-segment",
          shapeId: workingShape.id,
          segIdx: hit.segIdx,
          t: clamp(hit.t, 0.15, 0.85),
          startX: pt.x,
          startY: pt.y,
          origNodes: JSON.parse(JSON.stringify(workingShape.nodes)),
          snapshotShapes: shapes,
        };
      }
      return;
    }

    if (activeTool === "node") {
      if (shape.type !== "vector") {
        activateVectorMode("node", shape);
      }
      return;
    }

    if (shape.locked) return;

    const pt = getFrameCoords(e.clientX, e.clientY, true);
    interactionRef.current = {
      mode: "move",
      shapeId: shape.id,
      startX: pt.x,
      startY: pt.y,
      origX: shape.x,
      origY: shape.y,
      origNodes: shape.nodes ? JSON.parse(JSON.stringify(shape.nodes)) : null,
      snapshotShapes: shapes,
    };
  };

  const handleShapeDoubleClick = (e, shape) => {
    e.stopPropagation();
    if (shape.locked || shape.type === "text") return;
    activateVectorMode("node", shape);
  };

  const handleResizePointerDown = (e, handle) => {
    e.stopPropagation();
    if (!selectedShape || selectedShape.locked) return;
    const pt = getFrameCoords(e.clientX, e.clientY, true);
    interactionRef.current = {
      mode: "resize",
      handle,
      shapeId: selectedShape.id,
      startX: pt.x,
      startY: pt.y,
      orig: {
        x: selectedShape.x,
        y: selectedShape.y,
        width: selectedShape.width,
        height: selectedShape.height,
      },
      origNodes: selectedShape.nodes
        ? JSON.parse(JSON.stringify(selectedShape.nodes))
        : null,
      snapshotShapes: shapes,
    };
  };

  const handleFrameResizePointerDown = (e, handle) => {
    e.stopPropagation();
    const pt = getFrameCoords(e.clientX, e.clientY, true);
    interactionRef.current = {
      mode: "resize-frame",
      handle,
      startX: pt.x,
      startY: pt.y,
      origW: frame.width,
      origH: frame.height,
    };
  };

  const handleRotatePointerDown = (e) => {
    e.stopPropagation();
    if (!selectedShape || selectedShape.locked) return;
    interactionRef.current = {
      mode: "rotate",
      shapeId: selectedShape.id,
      cx: selectedShape.x + selectedShape.width / 2,
      cy: selectedShape.y + selectedShape.height / 2,
      snapshotShapes: shapes,
    };
  };

  const handleNodePointerDown = (e, nodeIdx, part = "anchor") => {
    e.stopPropagation();
    if (
      !selectedShape ||
      selectedShape.type !== "vector" ||
      selectedShape.locked
    ) {
      return;
    }
    setSelectedNodeIdx(nodeIdx);
    const pt = getFrameCoords(e.clientX, e.clientY, true);
    interactionRef.current = {
      mode: "drag-node",
      shapeId: selectedShape.id,
      nodeIdx,
      part,
      startX: pt.x,
      startY: pt.y,
      origNodes: JSON.parse(JSON.stringify(selectedShape.nodes)),
      snapshotShapes: shapes,
    };
  };

  // Interactive Glass Light Angle & Intensity Dial Drag
  const updateLightFromDialEvent = useCallback(
    (clientX, clientY, commit = false) => {
      if (
        !lightDialRef.current ||
        !activeEffect ||
        activeEffect.type !== "glass"
      )
        return;
      const rect = lightDialRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      const dist = Math.hypot(dx, dy);
      const maxR = rect.width * 0.45;
      const intensity = Math.round(clamp((dist / maxR) * 100, 10, 100));
      updateEffect(
        activeEffect.id,
        { lightAngle: angle, lightIntensity: intensity },
        commit,
      );
    },
    [activeEffect, updateEffect],
  );

  // Global Pointer Move & Up
  useEffect(() => {
    if (!isActive) return;
    const onPointerMove = (e) => {
      const state = interactionRef.current;

      // Hover preview for Bend Segment Tool (`B`)
      if (!state && activeTool === "bend" && selectedShape?.type === "vector") {
        const pt = getFrameCoords(e.clientX, e.clientY, true);
        const hit = findClosestSegment(
          selectedShape.nodes,
          selectedShape.closed !== false,
          pt.x,
          pt.y,
          16 / zoom,
        );
        setHoveredSegment(
          hit
            ? {
                shapeId: selectedShape.id,
                segIdx: hit.segIdx,
                point: hit.point,
              }
            : null,
        );
      } else if (!state && hoveredSegment) {
        setHoveredSegment(null);
      }

      if (!state) return;

      if (state.mode === "light-dial") {
        updateLightFromDialEvent(e.clientX, e.clientY, false);
        return;
      }

      if (state.mode === "pan") {
        setPan({
          x: state.origPanX + (e.clientX - state.startClientX),
          y: state.origPanY + (e.clientY - state.startClientY),
        });
        return;
      }

      const pt = getFrameCoords(e.clientX, e.clientY, true);

      if (state.mode === "bend-segment") {
        const { segIdx, t, origNodes, startX, startY } = state;
        const dx = pt.x - startX;
        const dy = pt.y - startY;

        // Cubic Bezier midpoint pull factor: pulls curve smoothly right under the cursor
        const weightA = (1 - t) * 1.45;
        const weightB = t * 1.45;

        const nextNodes = origNodes.map((n) => ({
          ...n,
          handleIn: { ...(n.handleIn || { x: 0, y: 0 }) },
          handleOut: { ...(n.handleOut || { x: 0, y: 0 }) },
        }));

        const idxA = segIdx;
        const idxB = (segIdx + 1) % nextNodes.length;

        nextNodes[idxA].handleOut = {
          x: round2((origNodes[idxA].handleOut?.x || 0) + dx * weightA),
          y: round2((origNodes[idxA].handleOut?.y || 0) + dy * weightA),
        };
        nextNodes[idxB].handleIn = {
          x: round2((origNodes[idxB].handleIn?.x || 0) + dx * weightB),
          y: round2((origNodes[idxB].handleIn?.y || 0) + dy * weightB),
        };

        const bounds = computeNodesBounds(nextNodes);
        setLiveHud({
          x: pt.x,
          y: pt.y - 16,
          text: `Bend (${Math.round(dx)}, ${Math.round(dy)})`,
        });

        replaceCurrentShapes((prev) =>
          prev.map((s) =>
            s.id === state.shapeId ? { ...s, nodes: nextNodes, ...bounds } : s,
          ),
        );
        return;
      }

      if (state.mode === "draw-frame") {
        const x = Math.min(state.startX, pt.x);
        const y = Math.min(state.startY, pt.y);
        const w = Math.max(24, Math.abs(pt.x - state.startX));
        const h = Math.max(24, Math.abs(pt.y - state.startY));
        setDraftFrame({
          x: round1(x),
          y: round1(y),
          width: round1(w),
          height: round1(h),
        });
        setLiveHud({
          x: pt.x + 12,
          y: pt.y + 12,
          text: `${Math.round(w)} × ${Math.round(h)}`,
        });
        return;
      }

      if (state.mode === "resize-frame") {
        const dx = pt.x - state.startX;
        const dy = pt.y - state.startY;
        let nextW = state.origW;
        let nextH = state.origH;
        if (state.handle.includes("e"))
          nextW = Math.max(24, Math.round(state.origW + dx));
        if (state.handle.includes("s"))
          nextH = Math.max(24, Math.round(state.origH + dy));
        setFrame((f) => ({ ...f, width: nextW, height: nextH }));
        setLiveHud({
          x: nextW + 10,
          y: nextH + 10,
          text: `${nextW} × ${nextH}`,
        });
        return;
      }

      if (state.mode === "create") {
        if (activeTool === "path") {
          state.rawPoints.push(pt);
          const xs = state.rawPoints.map((p) => p.x);
          const ys = state.rawPoints.map((p) => p.y);
          const minX = Math.min(...xs);
          const minY = Math.min(...ys);
          const w = Math.max(2, Math.max(...xs) - minX);
          const h = Math.max(2, Math.max(...ys) - minY);
          const normPoints = state.rawPoints.map((p) => ({
            x: (p.x - minX) / w,
            y: (p.y - minY) / h,
          }));
          setDraftShape((prev) =>
            prev
              ? { ...prev, x: minX, y: minY, width: w, height: h, normPoints }
              : null,
          );
          return;
        }

        let x = Math.min(state.startX, pt.x);
        let y = Math.min(state.startY, pt.y);
        let w = Math.abs(pt.x - state.startX);
        let h = Math.abs(pt.y - state.startY);

        if (snapToGrid) {
          x = Math.round(x / gridSize) * gridSize;
          y = Math.round(y / gridSize) * gridSize;
          w = Math.max(gridSize, Math.round(w / gridSize) * gridSize);
          h = Math.max(gridSize, Math.round(h / gridSize) * gridSize);
        }

        if (e.shiftKey && activeTool !== "line") {
          const side = Math.max(w, h);
          w = side;
          h = side;
          if (pt.x < state.startX) x = state.startX - side;
          if (pt.y < state.startY) y = state.startY - side;
        }

        const lineDir =
          (pt.x >= state.startX && pt.y < state.startY) ||
          (pt.x < state.startX && pt.y >= state.startY)
            ? "bl-tr"
            : "tl-br";

        setDraftShape((prev) =>
          prev
            ? {
                ...prev,
                x: round1(x),
                y: round1(y),
                width: Math.max(2, round1(w)),
                height: Math.max(2, round1(h)),
                lineDir,
              }
            : null,
        );
        setLiveHud({
          x: pt.x + 12,
          y: pt.y + 12,
          text: `${Math.round(w)} × ${Math.round(h)}`,
        });
        return;
      }

      if (state.mode === "move") {
        const dx = pt.x - state.startX;
        const dy = pt.y - state.startY;
        const movingShape = state.snapshotShapes.find(
          (s) => s.id === state.shapeId,
        );
        if (!movingShape) return;

        let nextX = round1(state.origX + dx);
        let nextY = round1(state.origY + dy);

        if (snapToGrid) {
          nextX = Math.round(nextX / gridSize) * gridSize;
          nextY = Math.round(nextY / gridSize) * gridSize;
        }

        let guides = [];
        if (snapGuidesEnabled && !e.altKey) {
          const siblings = state.snapshotShapes.filter(
            (s) => s.id !== state.shapeId,
          );
          const snapRes = computeSmartSnap(
            {
              x: nextX,
              y: nextY,
              width: movingShape.width,
              height: movingShape.height,
            },
            frame,
            siblings,
            6 / zoom,
          );
          nextX = snapRes.x;
          nextY = snapRes.y;
          guides = snapRes.guides;
        }

        setActiveGuides(guides);
        const totalDx = nextX - state.origX;
        const totalDy = nextY - state.origY;

        replaceCurrentShapes((prev) =>
          prev.map((s) => {
            if (s.id !== state.shapeId) return s;
            return {
              ...s,
              x: nextX,
              y: nextY,
              nodes:
                s.type === "vector" && state.origNodes
                  ? state.origNodes.map((n) => ({
                      ...n,
                      x: round2(n.x + totalDx),
                      y: round2(n.y + totalDy),
                    }))
                  : s.nodes,
            };
          }),
        );
        return;
      }

      if (state.mode === "resize") {
        const { orig, handle } = state;
        const dx = pt.x - state.startX;
        const dy = pt.y - state.startY;
        let { x, y, width, height } = orig;

        if (handle.includes("e")) {
          width = Math.max(4, round1(orig.width + dx));
        }
        if (handle.includes("s")) {
          height = Math.max(4, round1(orig.height + dy));
        }
        if (handle.includes("w")) {
          const newW = Math.max(4, round1(orig.width - dx));
          x = round1(orig.x + (orig.width - newW));
          width = newW;
        }
        if (handle.includes("n")) {
          const newH = Math.max(4, round1(orig.height - dy));
          y = round1(orig.y + (orig.height - newH));
          height = newH;
        }

        let guides = [];
        if (snapGuidesEnabled && !e.altKey) {
          const siblings = state.snapshotShapes.filter(
            (s) => s.id !== state.shapeId,
          );
          const snapRes = computeSmartSnap(
            { x, y, width, height },
            frame,
            siblings,
            5 / zoom,
          );
          if (handle.includes("e") && snapRes.x !== x) {
            width = Math.max(4, round1(width + (snapRes.x - x)));
          } else if (handle.includes("w") && snapRes.x !== x) {
            const diffX = snapRes.x - x;
            x = snapRes.x;
            width = Math.max(4, round1(width - diffX));
          }
          if (handle.includes("s") && snapRes.y !== y) {
            height = Math.max(4, round1(height + (snapRes.y - y)));
          } else if (handle.includes("n") && snapRes.y !== y) {
            const diffY = snapRes.y - y;
            y = snapRes.y;
            height = Math.max(4, round1(height - diffY));
          }
          guides = snapRes.guides;
        }

        if ((e.shiftKey || aspectLocked) && handle.length === 2) {
          const ratio = orig.width / Math.max(1, orig.height);
          height = round1(width / ratio);
        }

        setActiveGuides(guides);

        replaceCurrentShapes((prev) =>
          prev.map((s) => {
            if (s.id !== state.shapeId) return s;
            return {
              ...s,
              x,
              y,
              width,
              height,
              nodes:
                s.type === "vector" && state.origNodes
                  ? transformShapeNodes(state.origNodes, orig, {
                      x,
                      y,
                      width,
                      height,
                    })
                  : s.nodes,
            };
          }),
        );
        return;
      }

      if (state.mode === "rotate") {
        const angleRad = Math.atan2(pt.y - state.cy, pt.x - state.cx);
        let deg = (angleRad * 180) / Math.PI + 90;
        if (deg < 0) deg += 360;
        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        } else {
          deg = round1(deg);
        }
        const finalDeg = deg % 360;
        setLiveHud({
          x: pt.x + 12,
          y: pt.y + 12,
          text: `${round1(finalDeg)}°`,
        });
        replaceCurrentShapes((prev) =>
          prev.map((s) =>
            s.id === state.shapeId ? { ...s, rotation: finalDeg } : s,
          ),
        );
        return;
      }

      if (state.mode === "drag-node") {
        const { nodeIdx, part, origNodes } = state;
        const nextNodes = origNodes.map((n) => ({
          ...n,
          handleIn: { ...(n.handleIn || { x: 0, y: 0 }) },
          handleOut: { ...(n.handleOut || { x: 0, y: 0 }) },
        }));
        const target = nextNodes[nodeIdx];
        if (!target) return;

        let nx = pt.x;
        let ny = pt.y;
        if (snapToGrid) {
          nx = Math.round(nx / gridSize) * gridSize;
          ny = Math.round(ny / gridSize) * gridSize;
        }

        if (part === "anchor") {
          if (snapGuidesEnabled && !e.altKey) {
            const thresh = 5 / zoom;
            const xCandidates = [0, frame.width / 2, frame.width];
            const yCandidates = [0, frame.height / 2, frame.height];
            origNodes.forEach((on, idx) => {
              if (idx !== nodeIdx) {
                xCandidates.push(on.x);
                yCandidates.push(on.y);
              }
            });
            for (const xc of xCandidates) {
              if (Math.abs(xc - nx) <= thresh) {
                nx = xc;
                break;
              }
            }
            for (const yc of yCandidates) {
              if (Math.abs(yc - ny) <= thresh) {
                ny = yc;
                break;
              }
            }
          }

          target.x = round1(nx);
          target.y = round1(ny);
        } else if (part === "handleIn") {
          const hx = round1(nx - target.x);
          const hy = round1(ny - target.y);
          target.handleIn = { x: hx, y: hy };
          if (target.mode === "smooth" && !e.altKey) {
            target.handleOut = { x: -hx, y: -hy };
          }
        } else if (part === "handleOut") {
          const hx = round1(nx - target.x);
          const hy = round1(ny - target.y);
          target.handleOut = { x: hx, y: hy };
          if (target.mode === "smooth" && !e.altKey) {
            target.handleIn = { x: -hx, y: -hy };
          }
        }

        const bounds = computeNodesBounds(nextNodes);
        replaceCurrentShapes((prev) =>
          prev.map((s) =>
            s.id === state.shapeId ? { ...s, nodes: nextNodes, ...bounds } : s,
          ),
        );
      }
    };

    const onPointerUp = (e) => {
      const state = interactionRef.current;
      if (!state) return;

      setActiveGuides([]);
      setLiveHud(null);

      if (state.mode === "light-dial") {
        updateLightFromDialEvent(e.clientX, e.clientY, true);
      } else if (state.mode === "draw-frame" && draftFrame) {
        if (draftFrame.width >= 24 && draftFrame.height >= 24) {
          setFrame((f) => ({
            ...f,
            width: Math.round(draftFrame.width),
            height: Math.round(draftFrame.height),
          }));
          showToast(
            `Frame resized to ${Math.round(draftFrame.width)} × ${Math.round(
              draftFrame.height,
            )}`,
          );
        }
        setDraftFrame(null);
        setFrameSelected(true);
        setActiveTool("select");
      } else if (state.mode === "create" && draftShape) {
        let finalized = { ...draftShape };
        if (finalized.type === "path" && state.rawPoints.length > 2) {
          const simplified = simplifyPoints(state.rawPoints, 1.6);
          const xs = simplified.map((p) => p.x);
          const ys = simplified.map((p) => p.y);
          const minX = Math.min(...xs);
          const minY = Math.min(...ys);
          const w = Math.max(4, Math.max(...xs) - minX);
          const h = Math.max(4, Math.max(...ys) - minY);
          finalized = {
            ...finalized,
            x: round1(minX),
            y: round1(minY),
            width: round1(w),
            height: round1(h),
            normPoints: simplified.map((p) => ({
              x: (p.x - minX) / w,
              y: (p.y - minY) / h,
            })),
          };
        } else if (finalized.width < 5 && finalized.height < 5) {
          finalized = {
            ...finalized,
            width: Math.min(140, Math.round(frame.width * 0.32)),
            height: Math.min(100, Math.round(frame.height * 0.25)),
          };
        }

        commitShapes((prev) => [...prev, finalized]);
        setSelectedId(finalized.id);
        setFrameSelected(false);
        setDraftShape(null);
        setActiveTool("select");
      } else if (
        state.mode === "move" ||
        state.mode === "resize" ||
        state.mode === "rotate" ||
        state.mode === "drag-node" ||
        state.mode === "bend-segment"
      ) {
        setHistory((prev) => {
          const current = prev[historyIndex];
          if (
            JSON.stringify(current) === JSON.stringify(state.snapshotShapes)
          ) {
            return prev;
          }
          const copy = [...prev];
          copy[historyIndex] = state.snapshotShapes;
          return [...copy.slice(0, historyIndex + 1), current];
        });
        setHistoryIndex((idx) => {
          const current = history[idx];
          if (
            JSON.stringify(current) === JSON.stringify(state.snapshotShapes)
          ) {
            return idx;
          }
          return idx + 1;
        });
      }

      interactionRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [
    activeTool,
    aspectLocked,
    commitShapes,
    draftFrame,
    draftShape,
    frame,
    getFrameCoords,
    gridSize,
    history,
    historyIndex,
    hoveredSegment,
    replaceCurrentShapes,
    selectedShape,
    showToast,
    snapGuidesEnabled,
    snapToGrid,
    updateLightFromDialEvent,
    zoom,
    isActive,
  ]);

  // ============================================================================
  // RENDER SHAPE ELEMENT ON ARTBOARD (WITH FILL/STROKE OPACITY, STROKE POSITION, EFFECTS)
  // ============================================================================

  const renderSVGShape = (s, isDraft = false) => {
    if (!s.visible) return null;
    const cx = s.x + s.width / 2;
    const cy = s.y + s.height / 2;
    const transform =
      s.rotation && Math.abs(s.rotation) > 0.01
        ? `rotate(${s.rotation} ${cx} ${cy})`
        : undefined;

    const compiledFilter = !isDraft ? compileShapeFilterPrimitives(s) : null;

    const dashArray =
      !s.strokeNone && s.strokeStyle === "dashed"
        ? `${Math.max(4, s.strokeWidth * 2.5)},${Math.max(4, s.strokeWidth * 2)}`
        : !s.strokeNone && s.strokeStyle === "dotted"
          ? `1,${Math.max(4, s.strokeWidth * 2)}`
          : undefined;

    const fillOp = (s.fillOpacity ?? 100) / 100;
    const strokeOp = (s.strokeOpacity ?? 100) / 100;
    const hasStroke =
      !s.strokeNone &&
      (s.strokeWidth ?? 0) > 0 &&
      s.type !== "line" &&
      s.type !== "path";
    const strokePos = s.strokePosition || "inside";

    const effectiveStrokeWidth = s.strokeNone
      ? 0
      : hasStroke && (strokePos === "inside" || strokePos === "outside")
        ? s.strokeWidth * 2
        : s.strokeWidth;

    const insideClipId = `canvas_clip_in_${s.id}`;

    const sharedProps = {
      fill: s.fillNone ? "none" : s.fill,
      fillOpacity: s.fillNone ? 1 : fillOp,
      stroke: s.strokeNone ? "none" : s.stroke,
      strokeOpacity: s.strokeNone ? 1 : strokeOp,
      strokeWidth: effectiveStrokeWidth,
      strokeDasharray: dashArray,
      strokeLinecap: s.strokeLinecap,
      paintOrder:
        hasStroke && strokePos === "outside" ? "stroke fill" : undefined,
      clipPath:
        hasStroke && strokePos === "inside"
          ? `url(#${insideClipId})`
          : undefined,
      filter: compiledFilter ? `url(#${compiledFilter.id})` : undefined,
      opacity: isDraft ? 0.85 : s.opacity,
      transform,
      style: {
        cursor:
          activeTool === "bend"
            ? "crosshair"
            : activeTool === "select" || activeTool === "node"
              ? s.locked
                ? "not-allowed"
                : "move"
              : "crosshair",
      },
      onPointerDown: isDraft ? undefined : (e) => handleShapePointerDown(e, s),
      onDoubleClick: isDraft ? undefined : (e) => handleShapeDoubleClick(e, s),
    };

    const renderGeometry = (customProps) => {
      switch (s.type) {
        case "rect":
          return (
            <rect
              x={s.x}
              y={s.y}
              width={s.width}
              height={s.height}
              rx={Math.min(s.rx || 0, s.width / 2, s.height / 2)}
              {...customProps}
            />
          );
        case "ellipse":
          return (
            <ellipse
              cx={cx}
              cy={cy}
              rx={s.width / 2}
              ry={s.height / 2}
              {...customProps}
            />
          );
        case "polygon":
          if ((s.rx || 0) > 0) {
            const verts = getPolygonVertices(
              s.x,
              s.y,
              s.width,
              s.height,
              s.sides || 6,
            ).map((p) => ({
              ...p,
              handleIn: { x: 0, y: 0 },
              handleOut: { x: 0, y: 0 },
              mode: "corner",
            }));
            return (
              <path d={buildBezierPathD(verts, true, s.rx)} {...customProps} />
            );
          }
          return (
            <polygon
              points={getPolygonPoints(
                s.x,
                s.y,
                s.width,
                s.height,
                s.sides || 6,
              )}
              {...customProps}
            />
          );
        case "star":
          return (
            <polygon
              points={getStarPoints(
                s.x,
                s.y,
                s.width,
                s.height,
                s.points || 5,
                s.innerRadius || 0.45,
              )}
              {...customProps}
            />
          );
        case "vector":
          return (
            <path
              d={buildBezierPathD(s.nodes, s.closed !== false, s.rx || 0)}
              {...customProps}
            />
          );
        default:
          return null;
      }
    };

    if (s.type === "line") {
      const x1 = s.x;
      const y1 = s.lineDir === "bl-tr" ? s.y + s.height : s.y;
      const x2 = s.x + s.width;
      const y2 = s.lineDir === "bl-tr" ? s.y : s.y + s.height;
      return (
        <g
          key={s.id}
          onPointerDown={sharedProps.onPointerDown}
          onDoubleClick={sharedProps.onDoubleClick}
          style={sharedProps.style}
        >
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="transparent"
            strokeWidth={Math.max(14, s.strokeWidth + 10)}
            transform={transform}
          />
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={s.strokeNone ? s.fill : s.stroke}
            strokeOpacity={strokeOp}
            strokeWidth={Math.max(1, s.strokeWidth)}
            strokeDasharray={dashArray}
            strokeLinecap={s.strokeLinecap}
            filter={sharedProps.filter}
            opacity={sharedProps.opacity}
            transform={transform}
          />
        </g>
      );
    }

    if (s.type === "path") {
      const d = getSmoothPathD(s.x, s.y, s.width, s.height, s.normPoints);
      return (
        <g
          key={s.id}
          onPointerDown={sharedProps.onPointerDown}
          onDoubleClick={sharedProps.onDoubleClick}
          style={sharedProps.style}
        >
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(14, s.strokeWidth + 10)}
            transform={transform}
          />
          <path d={d} {...sharedProps} />
        </g>
      );
    }

    if (s.type === "text") {
      return (
        <text
          key={s.id}
          x={s.x}
          y={s.y + s.height * 0.78}
          fontFamily="Inter, system-ui, sans-serif"
          fontSize={s.fontSize || 28}
          fontWeight={s.fontWeight || "700"}
          style={{ userSelect: "none", ...sharedProps.style }}
          {...sharedProps}
        >
          {s.text}
        </text>
      );
    }

    return (
      <g key={s.id}>
        {hasStroke && strokePos === "inside" && (
          <defs>
            <clipPath id={insideClipId}>{renderGeometry({})}</clipPath>
          </defs>
        )}
        {renderGeometry(sharedProps)}
      </g>
    );
  };

  // ============================================================================
  // SELECTION BOX (WITH FIGMA BLUE DIMENSION PILL), NODE EDITOR & BEND OVERLAY
  // ============================================================================

  const renderSelectionOverlay = () => {
    if (!selectedShape || !selectedShape.visible) return null;

    // 1. BEND SEGMENT TOOL (`B`) OVERLAY
    if (activeTool === "bend" && selectedShape.type === "vector") {
      const nodes = selectedShape.nodes || [];
      const closed = selectedShape.closed !== false;
      const segCount = closed ? nodes.length : nodes.length - 1;
      const r = Math.max(4.5, 5 / zoom);

      return (
        <g>
          <path
            d={buildBezierPathD(nodes, closed, selectedShape.rx || 0)}
            fill="none"
            stroke="#0EA5E9"
            strokeWidth={1.6 / zoom}
            pointerEvents="none"
          />
          {hoveredSegment && hoveredSegment.shapeId === selectedShape.id && (
            <circle
              cx={hoveredSegment.point.x}
              cy={hoveredSegment.point.y}
              r={6 / zoom}
              fill="#0EA5E9"
              stroke="#FFFFFF"
              strokeWidth={1.8 / zoom}
              pointerEvents="none"
            />
          )}
          {Array.from({ length: segCount }).map((_, idx) => {
            const a = nodes[idx];
            const b = nodes[(idx + 1) % nodes.length];
            const mid = evalCubicBezier(a, b, 0.5);
            return (
              <circle
                key={`bend_mid_${idx}`}
                cx={mid.x}
                cy={mid.y}
                r={r}
                fill="#FFFFFF"
                stroke="#0EA5E9"
                strokeWidth={1.6 / zoom}
                style={{ cursor: "grab" }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const pt = getFrameCoords(e.clientX, e.clientY, true);
                  interactionRef.current = {
                    mode: "bend-segment",
                    shapeId: selectedShape.id,
                    segIdx: idx,
                    t: 0.5,
                    startX: pt.x,
                    startY: pt.y,
                    origNodes: JSON.parse(JSON.stringify(selectedShape.nodes)),
                    snapshotShapes: shapes,
                  };
                }}
              />
            );
          })}
          {nodes.map((n, idx) => (
            <rect
              key={`bend_v_${idx}`}
              x={n.x - 3.5 / zoom}
              y={n.y - 3.5 / zoom}
              width={7 / zoom}
              height={7 / zoom}
              fill="#FFFFFF"
              stroke="#0284C7"
              strokeWidth={1.4 / zoom}
              pointerEvents="none"
            />
          ))}
        </g>
      );
    }

    // 2. DIRECT NODE & BEZIER EDITING OVERLAY (`A`)
    if (activeTool === "node" && selectedShape.type === "vector") {
      const nodes = selectedShape.nodes || [];
      const closed = selectedShape.closed !== false;
      const segCount = closed ? nodes.length : nodes.length - 1;
      const nodeSize = Math.max(7, 8 / zoom);
      const handleRadius = Math.max(4, 4.5 / zoom);
      const midSize = Math.max(5.5, 6.5 / zoom);

      return (
        <g>
          <path
            d={buildBezierPathD(nodes, closed, selectedShape.rx || 0)}
            fill="none"
            stroke="#0EA5E9"
            strokeWidth={1.5 / zoom}
            pointerEvents="none"
          />

          {Array.from({ length: segCount }).map((_, idx) => {
            const a = nodes[idx];
            const b = nodes[(idx + 1) % nodes.length];
            if (!a || !b) return null;
            const mid = evalCubicBezier(a, b, 0.5);

            return (
              <g
                key={`mid_${idx}`}
                transform={`translate(${mid.x}, ${mid.y})`}
                style={{ cursor: "copy" }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  insertMidpointNode(idx);
                }}
              >
                <circle
                  r={midSize}
                  fill="#FFFFFF"
                  stroke="#38BDF8"
                  strokeWidth={1.3 / zoom}
                />
                <line
                  x1={-midSize * 0.45}
                  y1={0}
                  x2={midSize * 0.45}
                  y2={0}
                  stroke="#0284C7"
                  strokeWidth={1.3 / zoom}
                />
                <line
                  x1={0}
                  y1={-midSize * 0.45}
                  x2={0}
                  y2={midSize * 0.45}
                  stroke="#0284C7"
                  strokeWidth={1.3 / zoom}
                />
              </g>
            );
          })}

          {nodes.map((n, idx) => {
            const isSelectedNode = selectedNodeIdx === idx;
            const inX = n.x + (n.handleIn?.x || 0);
            const inY = n.y + (n.handleIn?.y || 0);
            const outX = n.x + (n.handleOut?.x || 0);
            const outY = n.y + (n.handleOut?.y || 0);
            const hasIn =
              Math.hypot(n.handleIn?.x || 0, n.handleIn?.y || 0) > 0.5;
            const hasOut =
              Math.hypot(n.handleOut?.x || 0, n.handleOut?.y || 0) > 0.5;

            return (
              <g key={`node_${idx}`}>
                {hasIn && (
                  <>
                    <line
                      x1={n.x}
                      y1={n.y}
                      x2={inX}
                      y2={inY}
                      stroke="#0EA5E9"
                      strokeWidth={1.2 / zoom}
                      pointerEvents="none"
                    />
                    <circle
                      cx={inX}
                      cy={inY}
                      r={handleRadius}
                      fill="#FFFFFF"
                      stroke="#0EA5E9"
                      strokeWidth={1.5 / zoom}
                      style={{ cursor: "pointer" }}
                      onPointerDown={(e) =>
                        handleNodePointerDown(e, idx, "handleIn")
                      }
                    />
                  </>
                )}

                {hasOut && (
                  <>
                    <line
                      x1={n.x}
                      y1={n.y}
                      x2={outX}
                      y2={outY}
                      stroke="#0EA5E9"
                      strokeWidth={1.2 / zoom}
                      pointerEvents="none"
                    />
                    <circle
                      cx={outX}
                      cy={outY}
                      r={handleRadius}
                      fill="#FFFFFF"
                      stroke="#0EA5E9"
                      strokeWidth={1.5 / zoom}
                      style={{ cursor: "pointer" }}
                      onPointerDown={(e) =>
                        handleNodePointerDown(e, idx, "handleOut")
                      }
                    />
                  </>
                )}

                {n.mode === "smooth" ? (
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={nodeSize * 0.62}
                    fill={isSelectedNode ? "#0EA5E9" : "#FFFFFF"}
                    stroke="#0284C7"
                    strokeWidth={1.8 / zoom}
                    style={{ cursor: "move" }}
                    onPointerDown={(e) =>
                      handleNodePointerDown(e, idx, "anchor")
                    }
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      toggleNodeMode(idx);
                    }}
                  />
                ) : (
                  <rect
                    x={n.x - nodeSize / 2}
                    y={n.y - nodeSize / 2}
                    width={nodeSize}
                    height={nodeSize}
                    rx={1.5 / zoom}
                    fill={isSelectedNode ? "#0EA5E9" : "#FFFFFF"}
                    stroke="#0284C7"
                    strokeWidth={1.8 / zoom}
                    style={{ cursor: "move" }}
                    onPointerDown={(e) =>
                      handleNodePointerDown(e, idx, "anchor")
                    }
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      toggleNodeMode(idx);
                    }}
                  />
                )}
              </g>
            );
          })}
        </g>
      );
    }

    // 3. STANDARD FIGMA BOUNDING BOX + 8 HANDLES + BLUE DIMENSION PILL (`V`)
    if (activeTool !== "select") return null;

    const { x, y, width, height, rotation, locked } = selectedShape;
    const cx = x + width / 2;
    const cy = y + height / 2;
    const handleSize = Math.max(6.5, 7 / zoom);
    const rotOffset = Math.max(18, 22 / zoom);
    const dimText = `${Math.round(width)} × ${Math.round(height)}`;
    const pillW = Math.max(54, dimText.length * 6.5 + 14);

    const handles = [
      { id: "nw", hx: x, hy: y, cursor: "nwse-resize" },
      { id: "n", hx: cx, hy: y, cursor: "ns-resize" },
      { id: "ne", hx: x + width, hy: y, cursor: "nesw-resize" },
      { id: "e", hx: x + width, hy: cy, cursor: "ew-resize" },
      { id: "se", hx: x + width, hy: y + height, cursor: "nwse-resize" },
      { id: "s", hx: cx, hy: y + height, cursor: "ns-resize" },
      { id: "sw", hx: x, hy: y + height, cursor: "nesw-resize" },
      { id: "w", hx: x, hy: cy, cursor: "ew-resize" },
    ];

    return (
      <g transform={rotation ? `rotate(${rotation} ${cx} ${cy})` : undefined}>
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill="none"
          stroke={locked ? "#F59E0B" : "#0EA5E9"}
          strokeWidth={1.5 / zoom}
          pointerEvents="none"
        />

        {/* Figma-style crisp sky-blue dimension pill below selected box */}
        <g
          transform={`translate(${cx}, ${y + height + 16 / zoom}) scale(${1 / zoom})`}
          pointerEvents="none"
        >
          <rect
            x={-pillW / 2}
            y={-9}
            width={pillW}
            height={18}
            rx={4}
            fill={locked ? "#F59E0B" : "#0EA5E9"}
          />
          <text
            x={0}
            y={3.5}
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
            fontSize="10"
            fontWeight="600"
          >
            {dimText}
          </text>
        </g>

        {!locked && (
          <>
            <line
              x1={cx}
              y1={y}
              x2={cx}
              y2={y - rotOffset}
              stroke="#0EA5E9"
              strokeWidth={1.4 / zoom}
              pointerEvents="none"
            />
            <circle
              cx={cx}
              cy={y - rotOffset}
              r={handleSize * 0.7}
              fill="#FFFFFF"
              stroke="#0EA5E9"
              strokeWidth={1.7 / zoom}
              style={{ cursor: "grab" }}
              onPointerDown={handleRotatePointerDown}
            />
            {handles.map((h) => (
              <rect
                key={h.id}
                x={h.hx - handleSize / 2}
                y={h.hy - handleSize / 2}
                width={handleSize}
                height={handleSize}
                rx={1 / zoom}
                fill="#FFFFFF"
                stroke="#0EA5E9"
                strokeWidth={1.6 / zoom}
                style={{ cursor: h.cursor }}
                onPointerDown={(e) => handleResizePointerDown(e, h.id)}
              />
            ))}
          </>
        )}
      </g>
    );
  };

  // Figma Blue Dashed Alignment Indicators
  const renderSmartGuides = () => {
    if (!activeGuides.length) return null;
    const arm = 3.2 / zoom;
    return (
      <g pointerEvents="none">
        {activeGuides.map((g, idx) => (
          <g key={`guide_${idx}`}>
            {g.orientation === "vertical" ? (
              <line
                x1={g.pos}
                y1={g.start}
                x2={g.pos}
                y2={g.end}
                stroke="#0EA5E9"
                strokeWidth={1.25 / zoom}
                strokeDasharray={`${3.5 / zoom},${3 / zoom}`}
              />
            ) : (
              <line
                x1={g.start}
                y1={g.pos}
                x2={g.end}
                y2={g.pos}
                stroke="#0EA5E9"
                strokeWidth={1.25 / zoom}
                strokeDasharray={`${3.5 / zoom},${3 / zoom}`}
              />
            )}
            {g.markers.map((m, mIdx) => (
              <g key={`m_${mIdx}`} transform={`translate(${m.x}, ${m.y})`}>
                <line
                  x1={-arm}
                  y1={-arm}
                  x2={arm}
                  y2={arm}
                  stroke="#0EA5E9"
                  strokeWidth={1.3 / zoom}
                />
                <line
                  x1={arm}
                  y1={-arm}
                  x2={-arm}
                  y2={arm}
                  stroke="#0EA5E9"
                  strokeWidth={1.3 / zoom}
                />
              </g>
            ))}
          </g>
        ))}
      </g>
    );
  };

  // ============================================================================
  // FLOATING BOTTOM DOCK SHAPE ITEMS
  // ============================================================================

  const shapeToolOptions = [
    { id: "rect", label: "Rectangle", key: "R", icon: Square },
    { id: "ellipse", label: "Ellipse", key: "O", icon: Circle },
    { id: "line", label: "Line", key: "L", icon: Minus },
    { id: "polygon", label: "Polygon", key: "P", icon: Hexagon },
    { id: "star", label: "Star", key: "S", icon: Star },
  ];

  const activeShapeMeta =
    shapeToolOptions.find((t) => t.id === lastShapeTool) || shapeToolOptions[0];
  const ActiveShapeIcon = activeShapeMeta.icon;

  // ============================================================================
  // IMPORT SVG HANDLER
  // ============================================================================

  const handleConfirmImport = () => {
    setImportError("");
    try {
      const result = parseImportedSVG(importInput);
      setFrame((f) => ({ ...f, width: result.width, height: result.height }));
      commitShapes(result.shapes);
      setSelectedId(result.shapes[result.shapes.length - 1]?.id || null);
      setFrameSelected(false);
      setImportModalOpen(false);
      setImportInput("");
      showToast(`Imported ${result.shapes.length} vector element(s)`);
    } catch (err) {
      setImportError(err.message || "Unable to parse SVG markup.");
    }
  };

  // ============================================================================
  // RENDER STUDIO UI
  // ============================================================================

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F5F5F5] text-slate-900 select-none font-sans">
      {/* ==================================================================== */}
      {/* 1. MINIMAL COMPACT TOP HEADER BAR                                    */}
      {/* ==================================================================== */}
      <header className="h-11 min-h-[44px] bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-2 z-20">
        {/* Brand + Active Document Pill */}
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-sky-600 flex items-center justify-center shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold tracking-tight text-slate-900">
              Re-Design
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-medium text-slate-600">
              {frame.name}
            </span>
          </div>
        </div>

        {/* Center Frame Presets & Snap Controls */}
        <div className="hidden md:flex items-center gap-2">
          <select
            aria-label="Frame preset"
            value={
              FRAME_PRESETS.find(
                (p) => p.width === frame.width && p.height === frame.height,
              )?.label || "custom"
            }
            onChange={(e) => {
              const found = FRAME_PRESETS.find(
                (p) => p.label === e.target.value,
              );
              if (found) {
                setFrame((f) => ({
                  ...f,
                  width: found.width,
                  height: found.height,
                }));
                showToast(`Frame set to ${found.label}`);
              }
            }}
            className="bg-slate-50 border border-slate-200 text-[11px] text-slate-700 font-medium rounded-md px-2 py-1 focus:outline-none focus:border-sky-500"
          >
            {FRAME_PRESETS.map((p) => (
              <option key={p.label} value={p.label}>
                {p.label}
              </option>
            ))}
            <option value="custom">
              Custom ({frame.width} × {frame.height})
            </option>
          </select>

          <button
            onClick={() => setSnapGuidesEnabled((s) => !s)}
            title="Toggle Smart Blue Alignment Guides"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              snapGuidesEnabled
                ? "bg-sky-50 text-sky-700 border-sky-200"
                : "bg-slate-50 text-slate-500 border-slate-200 hover:text-slate-700"
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span>Guides</span>
          </button>

          <button
            onClick={() => setShowGrid((g) => !g)}
            title="Toggle Pixel Grid"
            className={`p-1 rounded-md border transition-colors ${
              showGrid
                ? "bg-sky-50 text-sky-600 border-sky-200"
                : "bg-slate-50 text-slate-500 border-slate-200 hover:text-slate-700"
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Undo/Redo, Zoom & Quick Copy SVG */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-slate-100 border border-slate-200 rounded-md p-0.5">
            <button
              onClick={undo}
              disabled={historyIndex === 0}
              title="Undo (Ctrl+Z)"
              className="p-1 rounded text-slate-600 hover:bg-white disabled:opacity-35 disabled:pointer-events-none"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={redo}
              disabled={historyIndex >= history.length - 1}
              title="Redo (Ctrl+Shift+Z)"
              className="p-1 rounded text-slate-600 hover:bg-white disabled:opacity-35 disabled:pointer-events-none"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="hidden sm:flex items-center bg-slate-100 border border-slate-200 rounded-md p-0.5">
            <button
              onClick={() => setZoom((z) => clamp(round2(z - 0.15), 0.25, 2.5))}
              title="Zoom Out"
              className="p-1 rounded text-slate-600 hover:bg-white"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              title="Reset Zoom to 100%"
              className="px-1.5 text-[11px] font-mono font-medium text-slate-700 hover:text-sky-600"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => setZoom((z) => clamp(round2(z + 0.15), 0.25, 2.5))}
              title="Zoom In"
              className="p-1 rounded text-slate-600 hover:bg-white"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>

          <button
            onClick={() => handleCopyCode(rawSVGCode, "SVG code")}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-sky-500 hover:bg-sky-600 text-white shadow-2xs transition-colors"
          >
            <Copy className="w-3 h-3" />
            <span>Copy SVG</span>
          </button>
          <button
            onClick={onOpenPrototype}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 border border-slate-200 transition-colors"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>Prototype Studio</span>
          </button>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* MAIN 3-COLUMN WORKSPACE                                              */}
      {/* ==================================================================== */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* ================================================================== */}
        {/* 2. LEFT LAYERS & ASSETS SIDEBAR                                    */}
        {/* ================================================================== */}
        <aside className="w-60 shrink-0 bg-white border-r border-slate-200 flex flex-col min-h-0 z-10">
          <div className="flex border-b border-slate-200 bg-slate-50/70">
            <button
              onClick={() => setLeftTab("layers")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                leftTab === "layers"
                  ? "border-sky-500 text-slate-900 bg-white"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Layers
            </button>
            <button
              onClick={() => setLeftTab("templates")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                leftTab === "templates"
                  ? "border-sky-500 text-slate-900 bg-white"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              Presets
            </button>
          </div>

          {leftTab === "layers" ? (
            <>
              {/* Frame Root Node */}
              <div className="p-2 border-b border-slate-100">
                <div
                  onClick={() => {
                    setFrameSelected(true);
                    setSelectedId(null);
                    setActiveTool("select");
                  }}
                  className={`flex items-center justify-between px-2 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    frameSelected
                      ? "bg-sky-50 text-sky-700 border border-sky-200"
                      : "text-slate-700 hover:bg-slate-50 border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Frame className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span className="truncate">{frame.name}</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {frame.width}×{frame.height}
                  </span>
                </div>
              </div>

              {/* Shape Layers List (Supports Drag Reorder + Up/Down) */}
              <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                {shapes.length === 0 ? (
                  <div className="text-center py-8 px-3 text-[11px] text-slate-400 leading-relaxed">
                    Draw a box or shape on the frame, then press{" "}
                    <span className="font-mono font-semibold text-slate-600">
                      B
                    </span>{" "}
                    to bend edges or{" "}
                    <span className="font-mono font-semibold text-slate-600">
                      A
                    </span>{" "}
                    to edit nodes.
                  </div>
                ) : (
                  [...shapes].reverse().map((layer, revIdx) => {
                    const actualIdx = shapes.length - 1 - revIdx;
                    const isSelected = layer.id === selectedId;
                    return (
                      <div
                        key={layer.id}
                        draggable
                        onDragStart={() => setDragLayerId(layer.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          reorderLayerByDrag(dragLayerId, layer.id);
                          setDragLayerId(null);
                        }}
                        onClick={() => {
                          setSelectedId(layer.id);
                          setFrameSelected(false);
                          if (
                            (activeTool === "node" || activeTool === "bend") &&
                            layer.type !== "vector"
                          ) {
                            setActiveTool("select");
                          }
                        }}
                        onDoubleClick={() => {
                          setRenamingId(layer.id);
                          setRenameText(layer.name);
                        }}
                        className={`group flex items-center justify-between gap-1 px-1.5 py-1.5 rounded-md text-xs cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-sky-50 text-sky-900 border border-sky-200 font-medium"
                            : "text-slate-700 hover:bg-slate-50 border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <GripVertical className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 shrink-0 cursor-grab" />
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0 border border-slate-300"
                            style={{
                              backgroundColor: layer.fillNone
                                ? layer.stroke
                                : layer.fill,
                            }}
                          />
                          {renamingId === layer.id ? (
                            <input
                              autoFocus
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                              onBlur={() => {
                                if (renameText.trim()) {
                                  commitShapes((prev) =>
                                    prev.map((s) =>
                                      s.id === layer.id
                                        ? { ...s, name: renameText.trim() }
                                        : s,
                                    ),
                                  );
                                }

                                setRenamingId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") e.target.blur();
                                if (e.key === "Escape") setRenamingId(null);
                              }}
                              className="bg-white text-slate-900 px-1 py-0.5 rounded border border-sky-500 w-full text-xs focus:outline-none"
                            />
                          ) : (
                            <span
                              className={`truncate ${
                                !layer.visible ? "opacity-40 line-through" : ""
                              }`}
                            >
                              {layer.name}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              moveLayer(layer.id, "up");
                            }}
                            disabled={actualIdx === shapes.length - 1}
                            title="Bring Forward"
                            className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 disabled:opacity-25"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              moveLayer(layer.id, "down");
                            }}
                            disabled={actualIdx === 0}
                            title="Send Backward"
                            className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 disabled:opacity-25"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              commitShapes((prev) =>
                                prev.map((s) =>
                                  s.id === layer.id
                                    ? { ...s, visible: !s.visible }
                                    : s,
                                ),
                              );
                            }}
                            title={layer.visible ? "Hide" : "Show"}
                            className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500"
                          >
                            {layer.visible ? (
                              <Eye className="w-3 h-3" />
                            ) : (
                              <EyeOff className="w-3 h-3 text-slate-400" />
                            )}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              commitShapes((prev) =>
                                prev.map((s) =>
                                  s.id === layer.id
                                    ? { ...s, locked: !s.locked }
                                    : s,
                                ),
                              );
                            }}
                            title={layer.locked ? "Unlock" : "Lock"}
                            className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500"
                          >
                            {layer.locked ? (
                              <Lock className="w-3 h-3 text-amber-500" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Layers Footer: Import SVG + Duplicate/Delete */}
              <div className="p-2 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
                <button
                  onClick={() => setImportModalOpen(true)}
                  className="flex items-center gap-1 text-slate-600 hover:text-sky-600 font-medium px-2 py-1 rounded hover:bg-white border border-transparent hover:border-slate-200"
                >
                  <Upload className="w-3 h-3" />
                  Import SVG
                </button>
                {selectedShape && (
                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={() => duplicateShape(selectedShape.id)}
                      title="Duplicate (Ctrl+D)"
                      className="p-1 rounded text-slate-600 hover:text-sky-600 hover:bg-white"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteShape(selectedShape.id)}
                      title="Delete"
                      className="p-1 rounded text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* PRESETS TAB */
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Starter Compositions
              </div>
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => {
                    const fresh = tpl.shapes();
                    setFrame(tpl.frame);
                    commitShapes(fresh);
                    const last = fresh[fresh.length - 1] || null;
                    setSelectedId(last?.id || null);
                    setActiveEffectId(last?.effects?.[0]?.id || null);
                    setFrameSelected(false);
                    setActiveTool("select");
                    setLeftTab("layers");
                    showToast(`Loaded "${tpl.name}"`);
                  }}
                  className="w-full text-left p-2.5 rounded-lg bg-slate-50 hover:bg-sky-50/70 border border-slate-200 hover:border-sky-300 transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-800">
                    {tpl.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {tpl.desc}
                  </div>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* ================================================================== */}
        {/* 3. CENTER INFINITE CANVAS (#F5F5F5) & FLOATING BOTTOM FIGMA DOCK   */}
        {/* ================================================================== */}
        <main
          ref={viewportRef}
          onWheel={handleViewportWheel}
          onPointerDown={handleViewportPointerDown}
          style={{
            cursor: spacePressed ? "grab" : "default",
            backgroundImage: showGrid
              ? "radial-gradient(#cbd5e1 1px, transparent 1px)"
              : "none",
            backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
          className="flex-1 bg-[#F5F5F5] relative overflow-hidden flex items-center justify-center"
        >
          {/* Contextual Reshape / Bend Banner when in A or B mode */}
          {(activeTool === "node" || activeTool === "bend") && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-white border border-sky-200 shadow-sm px-3 py-1 rounded-full text-[11px] text-slate-700">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              <span className="font-semibold text-sky-700">
                {activeTool === "bend" ? "Bend Tool (B):" : "Node Edit (A):"}
              </span>
              <span>
                {activeTool === "bend"
                  ? "Drag any edge or midpoint handle to curve it organically"
                  : "Drag vertices or Bezier handles · Click + on edge to split"}
              </span>
              <button
                onClick={() => {
                  setActiveTool("select");
                  setSelectedNodeIdx(null);
                  setHoveredSegment(null);
                }}
                className="ml-1 px-2 py-0.5 rounded-full bg-sky-500 text-white font-medium hover:bg-sky-600"
              >
                Done
              </button>
            </div>
          )}

          {/* Panned & Zoomed Artboard Frame */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px)`,
            }}
            className="relative flex flex-col items-start"
          >
            {/* Top-Left Frame Title Pill */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFrameSelected(true);
                setSelectedId(null);
                setActiveTool("select");
              }}
              className={`mb-1.5 flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
                frameSelected
                  ? "bg-sky-500 text-white"
                  : "text-slate-400 hover:text-sky-600"
              }`}
            >
              <Frame className="w-3 h-3" />
              <span>
                {frame.name} · {frame.width} × {frame.height}
              </span>
            </button>

            {/* White Artboard Frame */}
            <div
              style={{
                width: frame.width * zoom,
                height: frame.height * zoom,
              }}
              className={`relative bg-white shadow-sm transition-[width,height] duration-75 ${
                frameSelected ? "ring-2 ring-sky-500" : "ring-1 ring-slate-200"
              }`}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${frame.width} ${frame.height}`}
                width={frame.width * zoom}
                height={frame.height * zoom}
                onPointerDown={handleFramePointerDown}
                className="block w-full h-full touch-none overflow-visible"
                style={{
                  cursor: spacePressed
                    ? "grab"
                    : activeTool === "select"
                      ? "default"
                      : "crosshair",
                }}
              >
                <defs>
                  {/* Transparent Checkerboard */}
                  <pattern
                    id="vf-light-checker"
                    width="16"
                    height="16"
                    patternUnits="userSpaceOnUse"
                  >
                    <rect width="8" height="8" fill="#FFFFFF" />
                    <rect x="8" y="0" width="8" height="8" fill="#F1F5F9" />
                    <rect x="0" y="8" width="8" height="8" fill="#F1F5F9" />
                    <rect x="8" y="8" width="8" height="8" fill="#FFFFFF" />
                  </pattern>

                  {/* Artboard Grid */}
                  <pattern
                    id="vf-artboard-grid"
                    width={gridSize}
                    height={gridSize}
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d={`M ${gridSize} 0 L 0 0 0 ${gridSize}`}
                      fill="none"
                      stroke="rgba(14, 165, 233, 0.14)"
                      strokeWidth={0.75 / zoom}
                    />
                  </pattern>

                  {/* Frame Clip Path */}
                  <clipPath id="vf-canvas-frame-clip">
                    <rect
                      x={0}
                      y={0}
                      width={frame.width}
                      height={frame.height}
                    />
                  </clipPath>

                  {/* Compiled SVG Filter Definitions for Active Shape Effects */}
                  {shapes.map((s) => {
                    if (!s.visible) return null;
                    const compiled = compileShapeFilterPrimitives(s);
                    if (!compiled) return null;
                    return (
                      <filter
                        key={compiled.id}
                        id={compiled.id}
                        x="-35%"
                        y="-35%"
                        width="170%"
                        height="170%"
                        colorInterpolationFilters="sRGB"
                      >
                        {compiled.primitives.map((p, pIdx) => {
                          const Tag = p.tag;
                          // Convert kebab-case attributes to React camelCase props
                          const reactAttrs = {};
                          Object.entries(p.attrs).forEach(([k, v]) => {
                            const camel = k.replace(/-([a-z])/g, (_, l) =>
                              l.toUpperCase(),
                            );
                            reactAttrs[camel] = v;
                          });
                          if (p.children?.length) {
                            return (
                              <Tag key={pIdx} {...reactAttrs}>
                                {p.children.map((c, cIdx) => {
                                  const ChildTag = c.tag;
                                  return <ChildTag key={cIdx} {...c.attrs} />;
                                })}
                              </Tag>
                            );
                          }
                          return <Tag key={pIdx} {...reactAttrs} />;
                        })}
                      </filter>
                    );
                  })}
                </defs>

                {/* Frame Background Surface */}
                <rect
                  x={0}
                  y={0}
                  width={frame.width}
                  height={frame.height}
                  fill={
                    frame.bgMode === "checker"
                      ? "url(#vf-light-checker)"
                      : frame.bgMode === "slate"
                        ? "#0F172A"
                        : frame.bgMode === "custom"
                          ? frame.customBg
                          : "#FFFFFF"
                  }
                />

                {showGrid && (
                  <rect
                    x={0}
                    y={0}
                    width={frame.width}
                    height={frame.height}
                    fill="url(#vf-artboard-grid)"
                    pointerEvents="none"
                  />
                )}

                {/* User Shapes */}
                <g
                  clipPath={
                    frame.clipContent ? "url(#vf-canvas-frame-clip)" : undefined
                  }
                >
                  {shapes.map((s) => renderSVGShape(s, false))}
                  {draftShape && renderSVGShape(draftShape, true)}
                </g>

                {/* Draft Frame Marquee */}
                {draftFrame && (
                  <rect
                    x={draftFrame.x}
                    y={draftFrame.y}
                    width={draftFrame.width}
                    height={draftFrame.height}
                    fill="rgba(14, 165, 233, 0.08)"
                    stroke="#0EA5E9"
                    strokeWidth={1.5 / zoom}
                    strokeDasharray={`${4 / zoom},${3 / zoom}`}
                    pointerEvents="none"
                  />
                )}

                {/* Blue Dashed Smart Alignment Indications */}
                {renderSmartGuides()}

                {/* Selection Bounding Box / Direct Node Editor / Bend Handles */}
                {renderSelectionOverlay()}

                {/* Frame Direct Resize Handles */}
                {frameSelected && (
                  <g>
                    {[
                      {
                        id: "e",
                        hx: frame.width,
                        hy: frame.height / 2,
                        cursor: "ew-resize",
                      },
                      {
                        id: "s",
                        hx: frame.width / 2,
                        hy: frame.height,
                        cursor: "ns-resize",
                      },
                      {
                        id: "se",
                        hx: frame.width,
                        hy: frame.height,
                        cursor: "nwse-resize",
                      },
                    ].map((fh) => {
                      const hs = 8 / zoom;
                      return (
                        <rect
                          key={fh.id}
                          x={fh.hx - hs / 2}
                          y={fh.hy - hs / 2}
                          width={hs}
                          height={hs}
                          rx={1.5 / zoom}
                          fill="#FFFFFF"
                          stroke="#0EA5E9"
                          strokeWidth={1.8 / zoom}
                          style={{ cursor: fh.cursor }}
                          onPointerDown={(e) =>
                            handleFrameResizePointerDown(e, fh.id)
                          }
                        />
                      );
                    })}
                  </g>
                )}

                {/* Floating Live Drag/Bend HUD Pill */}
                {liveHud && (
                  <g
                    transform={`translate(${liveHud.x}, ${liveHud.y}) scale(${1 / zoom})`}
                    pointerEvents="none"
                  >
                    <rect
                      x={-42}
                      y={-10}
                      width={84}
                      height={19}
                      rx={4}
                      fill="#0F172A"
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontFamily="ui-monospace, monospace"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {liveHud.text}
                    </text>
                  </g>
                )}
              </svg>
            </div>
          </div>

          {/* ================================================================ */}
          {/* FLOATING BOTTOM FIGMA TOOLBAR DOCK                               */}
          {/* ================================================================ */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-white border border-slate-200/90 shadow-lg shadow-slate-300/50 rounded-2xl px-2 py-1.5">
            {/* Move / Select (V) */}
            <button
              onClick={() => {
                setActiveTool("select");
                setSelectedNodeIdx(null);
                setHoveredSegment(null);
                setShapesMenuOpen(false);
              }}
              title="Move / Select (V)"
              className={`p-2 rounded-xl transition-colors ${
                activeTool === "select"
                  ? "bg-sky-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <MousePointer2 className="w-4 h-4" />
            </button>

            {/* Direct Node Edit (A) */}
            <button
              onClick={() => {
                setShapesMenuOpen(false);
                activateVectorMode("node", selectedShape);
              }}
              title="Direct Node Edit (A)"
              className={`p-2 rounded-xl transition-colors ${
                activeTool === "node"
                  ? "bg-sky-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <MousePointer className="w-4 h-4" />
            </button>

            {/* Bend Segment Tool (B) */}
            <button
              onClick={() => {
                setShapesMenuOpen(false);
                activateVectorMode("bend", selectedShape);
              }}
              title="Bend Segment Tool (B)"
              className={`p-2 rounded-xl transition-colors ${
                activeTool === "bend"
                  ? "bg-sky-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Spline className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-slate-200 mx-0.5" />

            {/* Frame Tool (F) */}
            <button
              onClick={() => {
                setActiveTool("frame");
                setShapesMenuOpen(false);
              }}
              title="Frame Tool (F)"
              className={`p-2 rounded-xl transition-colors ${
                activeTool === "frame"
                  ? "bg-sky-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Frame className="w-4 h-4" />
            </button>

            {/* Shapes Split Button + Dropdown */}
            <div className="relative flex items-center">
              <button
                onClick={() => {
                  setActiveTool(lastShapeTool);
                  setShapesMenuOpen(false);
                }}
                title={`${activeShapeMeta.label} (${activeShapeMeta.key})`}
                className={`p-2 rounded-l-xl transition-colors ${
                  ["rect", "ellipse", "line", "polygon", "star"].includes(
                    activeTool,
                  )
                    ? "bg-sky-500 text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <ActiveShapeIcon className="w-4 h-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShapesMenuOpen((v) => !v);
                }}
                title="More Shapes"
                className={`px-1 py-2 rounded-r-xl transition-colors ${
                  ["rect", "ellipse", "line", "polygon", "star"].includes(
                    activeTool,
                  )
                    ? "bg-sky-500 text-white border-l border-sky-400/50"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <ChevronUp className="w-3 h-3" />
              </button>

              {shapesMenuOpen && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute bottom-12 left-0 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40"
                >
                  {shapeToolOptions.map((item) => {
                    const ItemIcon = item.icon;
                    const isCurrent = activeTool === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setLastShapeTool(item.id);
                          setActiveTool(item.id);
                          setShapesMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors ${
                          isCurrent
                            ? "bg-sky-50 text-sky-700 font-semibold"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <ItemIcon className="w-3.5 h-3.5 text-slate-500" />
                          {item.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {item.key}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pen Tool (N) */}
            <button
              onClick={() => {
                setActiveTool("path");
                setShapesMenuOpen(false);
              }}
              title="Pen / Freehand Path (N)"
              className={`p-2 rounded-xl transition-colors ${
                activeTool === "path"
                  ? "bg-sky-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <PenTool className="w-4 h-4" />
            </button>

            {/* Text Tool (T) */}
            <button
              onClick={() => {
                setActiveTool("text");
                setShapesMenuOpen(false);
              }}
              title="Text Tool (T)"
              className={`p-2 rounded-xl transition-colors ${
                activeTool === "text"
                  ? "bg-sky-500 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Type className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-slate-200 mx-0.5" />

            {/* Dev Mode / Live SVG Code Toggle (</>) */}
            <button
              onClick={() => setDevModeOpen((v) => !v)}
              title="Toggle Dev Mode & Live SVG Code"
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                devModeOpen
                  ? "bg-emerald-500 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-700"
              }`}
            >
              <Code2 className="w-4 h-4" />
              <span className="hidden sm:inline">Dev Mode</span>
            </button>
          </div>
        </main>

        {/* ================================================================== */}
        {/* FLOATING FIGMA GLASS / EFFECT SETTINGS POPOVER                     */}
        {/* ================================================================== */}
        {selectedShape && activeEffect && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="fixed bottom-4 right-[332px] z-40 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl shadow-slate-400/30 overflow-hidden"
          >
            {/* Popover Header */}
            <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Droplets className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {activeEffect.type === "glass"
                    ? "Glass"
                    : activeEffect.type === "drop-shadow"
                      ? "Drop Shadow"
                      : activeEffect.type === "inner-shadow"
                        ? "Inner Shadow"
                        : activeEffect.type === "layer-blur"
                          ? "Layer Blur"
                          : "Background Blur"}
                </span>
              </div>
              <button
                onClick={() => setActiveEffectId(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Glass Effect Controls (Matches Figma Glass Popover) */}
            {activeEffect.type === "glass" && (
              <div className="p-3.5 space-y-3.5">
                {/* Light Angle & Intensity Interactive Dial */}
                <div className="flex items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
                  <span className="text-xs font-medium text-slate-500">
                    Light
                  </span>
                  <div className="flex items-center gap-2">
                    <div
                      ref={lightDialRef}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        interactionRef.current = { mode: "light-dial" };
                        updateLightFromDialEvent(e.clientX, e.clientY, false);
                      }}
                      title="Drag to adjust Light Angle & Intensity"
                      className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 relative flex items-center justify-center cursor-crosshair"
                    >
                      <div className="w-3 h-3 rounded-xs border border-slate-400 bg-white/80" />
                      {(() => {
                        const rad =
                          ((activeEffect.lightAngle ?? -45) * Math.PI) / 180;
                        const r =
                          ((activeEffect.lightIntensity ?? 80) / 100) * 18;
                        const lx = Math.cos(rad) * r;
                        const ly = Math.sin(rad) * r;
                        return (
                          <div
                            style={{
                              transform: `translate(${lx}px, ${ly}px)`,
                            }}
                            className="absolute w-3.5 h-3.5 rounded-full bg-sky-500 text-white flex items-center justify-center shadow-xs pointer-events-none"
                          >
                            <Sun className="w-2.5 h-2.5" />
                          </div>
                        );
                      })()}
                    </div>
                    <div className="space-y-1 w-16">
                      <div className="flex items-center bg-slate-100 rounded-md px-2 py-1 text-[11px] font-mono">
                        <input
                          type="number"
                          min={-180}
                          max={180}
                          value={activeEffect.lightAngle ?? -45}
                          onChange={(e) =>
                            updateEffect(
                              activeEffect.id,
                              { lightAngle: parseInt(e.target.value, 10) || 0 },
                              true,
                            )
                          }
                          className="w-full bg-transparent text-slate-800 focus:outline-none"
                        />
                        <span className="text-slate-400">°</span>
                      </div>
                      <div className="flex items-center bg-slate-100 rounded-md px-2 py-1 text-[11px] font-mono">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={activeEffect.lightIntensity ?? 80}
                          onChange={(e) =>
                            updateEffect(
                              activeEffect.id,
                              {
                                lightIntensity: clamp(
                                  parseInt(e.target.value, 10) || 0,
                                  0,
                                  100,
                                ),
                              },
                              true,
                            )
                          }
                          className="w-full bg-transparent text-slate-800 focus:outline-none"
                        />
                        <span className="text-slate-400">%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Refraction, Depth, Dispersion, Frost, Splay Sliders */}
                {[
                  {
                    label: "Refraction",
                    key: "refraction",
                    min: 0,
                    max: 100,
                    def: 80,
                  },
                  { label: "Depth", key: "depth", min: 0, max: 100, def: 20 },
                  {
                    label: "Dispersion",
                    key: "dispersion",
                    min: 0,
                    max: 100,
                    def: 50,
                  },
                  { label: "Frost", key: "frost", min: 0, max: 40, def: 4 },
                  { label: "Splay", key: "splay", min: 0, max: 100, def: 0 },
                ].map((param) => {
                  const val = activeEffect[param.key] ?? param.def;
                  return (
                    <div
                      key={param.key}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] font-medium text-slate-500 w-16 shrink-0">
                        {param.label}
                      </span>
                      <input
                        type="range"
                        min={param.min}
                        max={param.max}
                        value={val}
                        onChange={(e) =>
                          updateEffect(
                            activeEffect.id,
                            { [param.key]: parseInt(e.target.value, 10) },
                            false,
                          )
                        }
                        onMouseUp={() =>
                          updateEffect(
                            activeEffect.id,
                            { [param.key]: val },
                            true,
                          )
                        }
                        className="flex-1 accent-sky-500 h-1.5 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={param.min}
                        max={param.max}
                        value={val}
                        onChange={(e) =>
                          updateEffect(
                            activeEffect.id,
                            {
                              [param.key]: clamp(
                                parseInt(e.target.value, 10) || 0,
                                param.min,
                                param.max,
                              ),
                            },
                            true,
                          )
                        }
                        className="w-11 bg-slate-100 rounded-md px-1.5 py-1 text-right font-mono text-[11px] text-slate-800 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Drop Shadow & Inner Shadow Controls */}
            {(activeEffect.type === "drop-shadow" ||
              activeEffect.type === "inner-shadow") && (
              <div className="p-3.5 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                    <span className="text-slate-400">X</span>
                    <input
                      type="number"
                      value={activeEffect.x ?? 0}
                      onChange={(e) =>
                        updateEffect(
                          activeEffect.id,
                          { x: parseFloat(e.target.value) || 0 },
                          true,
                        )
                      }
                      className="w-12 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                    <span className="text-slate-400">Y</span>
                    <input
                      type="number"
                      value={activeEffect.y ?? 6}
                      onChange={(e) =>
                        updateEffect(
                          activeEffect.id,
                          { y: parseFloat(e.target.value) || 0 },
                          true,
                        )
                      }
                      className="w-12 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">Blur</span>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={activeEffect.blur ?? 12}
                    onChange={(e) =>
                      updateEffect(
                        activeEffect.id,
                        { blur: parseInt(e.target.value, 10) },
                        true,
                      )
                    }
                    className="flex-1 accent-sky-500"
                  />
                  <span className="font-mono text-xs w-8 text-right">
                    {activeEffect.blur ?? 12}
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-slate-100 rounded-md p-1.5">
                  <input
                    type="color"
                    value={activeEffect.color || "#0F172A"}
                    onChange={(e) =>
                      updateEffect(
                        activeEffect.id,
                        { color: e.target.value },
                        true,
                      )
                    }
                    className="w-5 h-5 rounded border-0 p-0 cursor-pointer"
                  />
                  <span className="font-mono text-xs flex-1 uppercase">
                    {activeEffect.color || "#0F172A"}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={activeEffect.opacity ?? 25}
                    onChange={(e) =>
                      updateEffect(
                        activeEffect.id,
                        {
                          opacity: clamp(
                            parseInt(e.target.value, 10) || 0,
                            0,
                            100,
                          ),
                        },
                        true,
                      )
                    }
                    className="w-10 bg-white rounded px-1 py-0.5 text-right font-mono text-xs"
                  />
                  <span className="text-[11px] text-slate-400">%</span>
                </div>
              </div>
            )}

            {/* Layer Blur & Background Blur Controls */}
            {(activeEffect.type === "layer-blur" ||
              activeEffect.type === "background-blur") && (
              <div className="p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">Blur Radius</span>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={activeEffect.radius ?? 8}
                    onChange={(e) =>
                      updateEffect(
                        activeEffect.id,
                        { radius: parseInt(e.target.value, 10) },
                        true,
                      )
                    }
                    className="flex-1 accent-sky-500"
                  />
                  <span className="font-mono text-xs w-8 text-right">
                    {activeEffect.radius ?? 8}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* 4. RIGHT FIGMA DESIGN INSPECTOR & DEV MODE PANEL                   */}
        {/* ================================================================== */}
        <aside className="w-80 shrink-0 bg-white border-l border-slate-200 flex flex-col min-h-0 z-10">
          {/* Design / Dev Mode Top Switcher */}
          <div className="px-3 py-2 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
              <button
                onClick={() => setDevModeOpen(false)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  !devModeOpen
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Design
              </button>
              <button
                onClick={() => setDevModeOpen(true)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  devModeOpen
                    ? "bg-emerald-500 text-white shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Code2 className="w-3 h-3" />
                Dev Code
              </button>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          {/* ================================================================ */}
          {/* DEV MODE PANEL (CLEAN SVG / REACT JSX / MINIFIED)                */}
          {/* ================================================================ */}
          {devModeOpen ? (
            <div className="flex-1 flex flex-col min-h-0 bg-[#0F172A]">
              <div className="px-3 py-2 bg-[#1E293B] border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {[
                    { id: "svg", label: "Clean SVG" },
                    { id: "react", label: "React JSX" },
                    { id: "minified", label: "Minified" },
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      onClick={() => setCodeFormat(fmt.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                        codeFormat === fmt.id
                          ? "bg-sky-500/20 text-sky-300 border border-sky-400/30"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() =>
                    handleCopyCode(generatedCode, codeFormat.toUpperCase())
                  }
                  title="Copy Code"
                  className="p-1.5 rounded bg-slate-800 text-slate-200 hover:bg-sky-500 hover:text-white transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 overflow-auto p-3">
                <HighlightedCode code={generatedCode} />
              </div>

              <div className="p-3 bg-[#1E293B] border-t border-slate-800 flex items-center justify-between gap-2">
                <button
                  onClick={() =>
                    handleCopyCode(generatedCode, codeFormat.toUpperCase())
                  }
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy {codeFormat === "react" ? "JSX" : "SVG"}
                </button>
                <button
                  onClick={() =>
                    handleExportAsset(codeFormat === "react" ? "JSX" : "SVG", 1)
                  }
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>
          ) : (
            /* ============================================================== */
            /* FIGMA DESIGN INSPECTOR SECTIONS                                */
            /* ============================================================== */
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
              {frameSelected || !selectedShape ? (
                /* FRAME INSPECTOR */
                <div className="p-3.5 space-y-4">
                  <div className="text-xs font-semibold text-slate-900">
                    {frame.name}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between bg-slate-100 rounded-md px-2.5 py-1.5 text-xs">
                      <span className="text-slate-400">W</span>
                      <input
                        type="number"
                        min={16}
                        max={4000}
                        value={frame.width}
                        onChange={(e) =>
                          setFrame((f) => ({
                            ...f,
                            width: clamp(
                              parseInt(e.target.value, 10) || 100,
                              16,
                              4000,
                            ),
                          }))
                        }
                        className="w-16 bg-transparent text-right font-mono text-slate-900 focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center justify-between bg-slate-100 rounded-md px-2.5 py-1.5 text-xs">
                      <span className="text-slate-400">H</span>
                      <input
                        type="number"
                        min={16}
                        max={4000}
                        value={frame.height}
                        onChange={(e) =>
                          setFrame((f) => ({
                            ...f,
                            height: clamp(
                              parseInt(e.target.value, 10) || 100,
                              16,
                              4000,
                            ),
                          }))
                        }
                        className="w-16 bg-transparent text-right font-mono text-slate-900 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Background
                    </div>
                    <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-lg">
                      {[
                        { id: "checker", label: "None" },
                        { id: "white", label: "White" },
                        { id: "slate", label: "Dark" },
                        { id: "custom", label: "Color" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() =>
                            setFrame((f) => ({ ...f, bgMode: opt.id }))
                          }
                          className={`py-1 rounded-md text-[11px] font-medium transition-colors ${
                            frame.bgMode === opt.id
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {frame.bgMode === "custom" && (
                      <div className="flex items-center gap-2 bg-slate-100 rounded-md p-1.5">
                        <input
                          type="color"
                          value={frame.customBg}
                          onChange={(e) =>
                            setFrame((f) => ({
                              ...f,
                              customBg: e.target.value,
                            }))
                          }
                          className="w-5 h-5 rounded border-0 p-0 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={frame.customBg}
                          onChange={(e) =>
                            setFrame((f) => ({
                              ...f,
                              customBg: e.target.value,
                            }))
                          }
                          className="flex-1 bg-transparent font-mono text-xs uppercase focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-slate-700">Clip content</span>
                    <input
                      type="checkbox"
                      checked={frame.clipContent}
                      onChange={(e) =>
                        setFrame((f) => ({
                          ...f,
                          clipContent: e.target.checked,
                        }))
                      }
                      className="accent-sky-500 w-4 h-4 rounded"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {/* LAYER HEADER & RESHAPE / BEND QUICK ACTIONS */}
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        {selectedShape.name}
                      </span>
                      {selectedShape.type !== "text" && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              activateVectorMode("bend", selectedShape)
                            }
                            title="Bend Edges (B)"
                            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                              activeTool === "bend"
                                ? "bg-sky-500 text-white border-sky-500"
                                : "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100"
                            }`}
                          >
                            <Spline className="w-3 h-3" />
                            Bend
                          </button>
                          <button
                            onClick={() =>
                              activateVectorMode("node", selectedShape)
                            }
                            title="Edit Vector Nodes (A)"
                            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                              activeTool === "node"
                                ? "bg-sky-500 text-white border-sky-500"
                                : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70"
                            }`}
                          >
                            Nodes
                          </button>
                        </div>
                      )}
                    </div>

                    {selectedShape.type === "vector" && (
                      <div className="flex items-center gap-1 pt-0.5">
                        <button
                          onClick={smoothAllNodes}
                          className="flex-1 py-1 rounded bg-slate-100 hover:bg-sky-50 text-[10px] font-medium text-slate-700 hover:text-sky-700"
                        >
                          Smooth Curves
                        </button>
                        <button
                          onClick={sharpenAllNodes}
                          className="flex-1 py-1 rounded bg-slate-100 hover:bg-sky-50 text-[10px] font-medium text-slate-700 hover:text-sky-700"
                        >
                          Sharp Corners
                        </button>
                        {activeTool === "node" && selectedNodeIdx !== null && (
                          <button
                            onClick={deleteSelectedNode}
                            title="Delete Selected Node"
                            className="p-1 rounded bg-rose-50 text-rose-500 hover:bg-rose-100"
                          >
                            <Scissors className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 1. POSITION SECTION */}
                  <div className="p-3 space-y-2.5">
                    <div className="text-[11px] font-semibold text-slate-800">
                      Position
                    </div>

                    {/* Alignment Row */}
                    <div className="grid grid-cols-6 gap-1 bg-slate-100 p-1 rounded-lg">
                      {[
                        { id: "left", icon: AlignLeft, title: "Align Left" },
                        {
                          id: "centerH",
                          icon: AlignCenterHorizontal,
                          title: "Align Horizontal Centers",
                        },
                        { id: "right", icon: AlignRight, title: "Align Right" },
                        {
                          id: "top",
                          icon: AlignStartVertical,
                          title: "Align Top",
                        },
                        {
                          id: "centerV",
                          icon: AlignCenterVertical,
                          title: "Align Vertical Centers",
                        },
                        {
                          id: "bottom",
                          icon: AlignEndVertical,
                          title: "Align Bottom",
                        },
                      ].map((btn) => {
                        const Icon = btn.icon;
                        return (
                          <button
                            key={btn.id}
                            onClick={() => alignSelected(btn.id)}
                            title={btn.title}
                            className="flex items-center justify-center py-1 rounded text-slate-600 hover:text-sky-600 hover:bg-white transition-colors"
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                    </div>

                    {/* X & Y Coordinates */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                        <span className="text-slate-400">X</span>
                        <input
                          type="number"
                          step="any"
                          value={round1(selectedShape.x || 0)}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!isNaN(val))
                              updateSelectedShape({ x: val }, true);
                          }}
                          className="w-16 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                        <span className="text-slate-400">Y</span>
                        <input
                          type="number"
                          step="any"
                          value={round1(selectedShape.y || 0)}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!isNaN(val))
                              updateSelectedShape({ y: val }, true);
                          }}
                          className="w-16 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                        />
                      </label>
                    </div>

                    {/* Rotation & Flip H/V */}
                    <div className="flex items-center gap-1.5">
                      <label className="flex-1 flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                        <RotateCw className="w-3 h-3 text-slate-400" />
                        <div className="flex items-center font-mono">
                          <input
                            type="number"
                            step="any"
                            value={round1(selectedShape.rotation || 0)}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (!isNaN(val)) {
                                updateSelectedShape(
                                  { rotation: val % 360 },
                                  true,
                                );
                              }
                            }}
                            className="w-12 bg-transparent text-right text-slate-800 focus:outline-none"
                          />
                          <span className="text-slate-400">°</span>
                        </div>
                      </label>
                      <button
                        onClick={() => flipSelected("h")}
                        title="Flip Horizontal"
                        className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200/70 text-slate-600"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => flipSelected("v")}
                        title="Flip Vertical"
                        className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200/70 text-slate-600"
                      >
                        <FlipVertical2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 2. LAYOUT SECTION */}
                  <div className="p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-800">
                      Layout
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label className="flex-1 flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                        <span className="text-slate-400">W</span>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={round1(selectedShape.width || 1)}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              parseFloat(e.target.value) || 1,
                            );
                            if (aspectLocked && selectedShape.width > 0) {
                              const ratio =
                                selectedShape.height / selectedShape.width;
                              updateSelectedShape(
                                { width: val, height: round1(val * ratio) },
                                true,
                              );
                            } else {
                              updateSelectedShape({ width: val }, true);
                            }
                          }}
                          className="w-14 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                        />
                      </label>
                      <label className="flex-1 flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                        <span className="text-slate-400">H</span>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={round1(selectedShape.height || 1)}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              parseFloat(e.target.value) || 1,
                            );
                            if (aspectLocked && selectedShape.height > 0) {
                              const ratio =
                                selectedShape.width / selectedShape.height;
                              updateSelectedShape(
                                { height: val, width: round1(val * ratio) },
                                true,
                              );
                            } else {
                              updateSelectedShape({ height: val }, true);
                            }
                          }}
                          className="w-14 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                        />
                      </label>
                      <button
                        onClick={() => setAspectLocked((v) => !v)}
                        title="Constrain Proportions"
                        className={`p-1.5 rounded-md transition-colors ${
                          aspectLocked
                            ? "bg-sky-50 text-sky-600"
                            : "bg-slate-100 text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {aspectLocked ? (
                          <Link2 className="w-3.5 h-3.5" />
                        ) : (
                          <Unlink2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 3. APPEARANCE SECTION (OPACITY & CORNER RADIUS) */}
                  <div className="p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-800">
                      Appearance
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                        <span className="text-slate-400">Opacity</span>
                        <div className="flex items-center font-mono">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={Math.round(
                              (selectedShape.opacity ?? 1) * 100,
                            )}
                            onChange={(e) =>
                              updateSelectedShape(
                                {
                                  opacity:
                                    clamp(
                                      parseInt(e.target.value, 10) || 0,
                                      0,
                                      100,
                                    ) / 100,
                                },
                                true,
                              )
                            }
                            className="w-10 bg-transparent text-right text-slate-800 focus:outline-none"
                          />
                          <span className="text-slate-400">%</span>
                        </div>
                      </label>

                      {(selectedShape.type === "rect" ||
                        selectedShape.type === "polygon" ||
                        selectedShape.type === "vector") && (
                        <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                          <CornerUpLeft className="w-3 h-3 text-slate-400" />
                          <input
                            type="number"
                            min={0}
                            max={500}
                            value={selectedShape.rx || 0}
                            onChange={(e) =>
                              updateSelectedShape(
                                {
                                  rx: Math.max(
                                    0,
                                    parseInt(e.target.value, 10) || 0,
                                  ),
                                },
                                true,
                              )
                            }
                            className="w-12 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                          />
                        </label>
                      )}
                    </div>

                    {/* Polygon / Star / Text Specific Geometry */}
                    {selectedShape.type === "polygon" && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-slate-500">
                          Sides
                        </span>
                        <input
                          type="range"
                          min={3}
                          max={12}
                          value={selectedShape.sides || 6}
                          onChange={(e) =>
                            updateSelectedShape(
                              { sides: parseInt(e.target.value, 10) },
                              true,
                            )
                          }
                          className="flex-1 accent-sky-500"
                        />
                        <span className="font-mono text-xs w-5 text-right">
                          {selectedShape.sides || 6}
                        </span>
                      </div>
                    )}

                    {selectedShape.type === "star" && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            Points
                          </span>
                          <input
                            type="range"
                            min={3}
                            max={12}
                            value={selectedShape.points || 5}
                            onChange={(e) =>
                              updateSelectedShape(
                                { points: parseInt(e.target.value, 10) },
                                true,
                              )
                            }
                            className="flex-1 accent-sky-500"
                          />
                          <span className="font-mono text-xs w-5 text-right">
                            {selectedShape.points || 5}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            Ratio
                          </span>
                          <input
                            type="range"
                            min={15}
                            max={85}
                            value={Math.round(
                              (selectedShape.innerRadius || 0.45) * 100,
                            )}
                            onChange={(e) =>
                              updateSelectedShape(
                                {
                                  innerRadius:
                                    parseInt(e.target.value, 10) / 100,
                                },
                                true,
                              )
                            }
                            className="flex-1 accent-sky-500"
                          />
                          <span className="font-mono text-xs w-8 text-right">
                            {Math.round(
                              (selectedShape.innerRadius || 0.45) * 100,
                            )}
                            %
                          </span>
                        </div>
                      </div>
                    )}

                    {selectedShape.type === "text" && (
                      <div className="space-y-1.5 pt-1">
                        <input
                          type="text"
                          value={selectedShape.text || ""}
                          onChange={(e) =>
                            updateSelectedShape({ text: e.target.value }, true)
                          }
                          className="w-full bg-slate-100 rounded-md px-2 py-1 text-xs text-slate-900 focus:outline-none"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                            <span className="text-slate-400">Size</span>
                            <input
                              type="number"
                              min={8}
                              max={200}
                              value={selectedShape.fontSize || 28}
                              onChange={(e) =>
                                updateSelectedShape(
                                  {
                                    fontSize:
                                      parseInt(e.target.value, 10) || 16,
                                  },
                                  true,
                                )
                              }
                              className="w-10 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                            />
                          </label>
                          <select
                            value={selectedShape.fontWeight || "700"}
                            onChange={(e) =>
                              updateSelectedShape(
                                { fontWeight: e.target.value },
                                true,
                              )
                            }
                            className="bg-slate-100 rounded-md px-2 py-1 text-xs text-slate-800 focus:outline-none"
                          >
                            <option value="400">Regular</option>
                            <option value="600">SemiBold</option>
                            <option value="700">Bold</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 4. FILL SECTION (COLOR SWATCH + HEX + OPACITY % + EYE/REMOVE) */}
                  {selectedShape.type !== "line" && (
                    <div className="p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-800">
                          Fill
                        </span>
                        <button
                          onClick={() =>
                            updateSelectedShape(
                              { fillNone: !selectedShape.fillNone },
                              true,
                            )
                          }
                          title={
                            selectedShape.fillNone ? "Add Fill" : "Remove Fill"
                          }
                          className="p-0.5 rounded hover:bg-slate-100 text-slate-500"
                        >
                          {selectedShape.fillNone ? (
                            <Plus className="w-3.5 h-3.5" />
                          ) : (
                            <Minus className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {!selectedShape.fillNone && (
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 flex items-center gap-1.5 bg-slate-100 rounded-md px-2 py-1">
                            <input
                              type="color"
                              value={normalizeHex(selectedShape.fill)}
                              onChange={(e) =>
                                updateSelectedShape(
                                  { fill: e.target.value },
                                  true,
                                )
                              }
                              className="w-4 h-4 rounded-xs border border-slate-300 p-0 cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              value={(selectedShape.fill || "#D9D9D9").replace(
                                "#",
                                "",
                              )}
                              onChange={(e) =>
                                updateSelectedShape(
                                  {
                                    fill: "#" + e.target.value.replace("#", ""),
                                  },
                                  true,
                                )
                              }
                              className="w-16 bg-transparent font-mono text-xs uppercase text-slate-800 focus:outline-none"
                            />
                            <div className="ml-auto flex items-center border-l border-slate-200 pl-1.5 font-mono text-xs">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={selectedShape.fillOpacity ?? 100}
                                onChange={(e) =>
                                  updateSelectedShape(
                                    {
                                      fillOpacity: clamp(
                                        parseInt(e.target.value, 10) || 0,
                                        0,
                                        100,
                                      ),
                                    },
                                    true,
                                  )
                                }
                                className="w-8 bg-transparent text-right text-slate-800 focus:outline-none"
                              />
                              <span className="text-slate-400 ml-0.5">%</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5. STROKE SECTION (COLOR + % + POSITION: INSIDE/CENTER/OUTSIDE + WEIGHT) */}
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-800">
                        Stroke
                      </span>
                      {selectedShape.type !== "line" && (
                        <button
                          onClick={() =>
                            updateSelectedShape(
                              { strokeNone: !selectedShape.strokeNone },
                              true,
                            )
                          }
                          title={
                            selectedShape.strokeNone
                              ? "Add Stroke"
                              : "Remove Stroke"
                          }
                          className="p-0.5 rounded hover:bg-slate-100 text-slate-500"
                        >
                          {selectedShape.strokeNone ? (
                            <Plus className="w-3.5 h-3.5" />
                          ) : (
                            <Minus className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    {(!selectedShape.strokeNone ||
                      selectedShape.type === "line") && (
                      <>
                        <div className="flex items-center gap-1.5 bg-slate-100 rounded-md px-2 py-1">
                          <input
                            type="color"
                            value={normalizeHex(selectedShape.stroke)}
                            onChange={(e) =>
                              updateSelectedShape(
                                { stroke: e.target.value },
                                true,
                              )
                            }
                            className="w-4 h-4 rounded-xs border border-slate-300 p-0 cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={(selectedShape.stroke || "#000000").replace(
                              "#",
                              "",
                            )}
                            onChange={(e) =>
                              updateSelectedShape(
                                {
                                  stroke: "#" + e.target.value.replace("#", ""),
                                },
                                true,
                              )
                            }
                            className="w-16 bg-transparent font-mono text-xs uppercase text-slate-800 focus:outline-none"
                          />
                          <div className="ml-auto flex items-center border-l border-slate-200 pl-1.5 font-mono text-xs">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={selectedShape.strokeOpacity ?? 100}
                              onChange={(e) =>
                                updateSelectedShape(
                                  {
                                    strokeOpacity: clamp(
                                      parseInt(e.target.value, 10) || 0,
                                      0,
                                      100,
                                    ),
                                  },
                                  true,
                                )
                              }
                              className="w-8 bg-transparent text-right text-slate-800 focus:outline-none"
                            />
                            <span className="text-slate-400 ml-0.5">%</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={selectedShape.strokePosition || "inside"}
                            onChange={(e) =>
                              updateSelectedShape(
                                { strokePosition: e.target.value },
                                true,
                              )
                            }
                            className="bg-slate-100 rounded-md px-2 py-1 text-xs text-slate-800 focus:outline-none"
                          >
                            <option value="inside">Inside</option>
                            <option value="center">Center</option>
                            <option value="outside">Outside</option>
                          </select>

                          <label className="flex items-center justify-between bg-slate-100 rounded-md px-2 py-1 text-xs">
                            <span className="text-slate-400">Weight</span>
                            <input
                              type="number"
                              min={0}
                              max={64}
                              step={0.5}
                              value={selectedShape.strokeWidth ?? 1}
                              onChange={(e) =>
                                updateSelectedShape(
                                  {
                                    strokeWidth: Math.max(
                                      0,
                                      parseFloat(e.target.value) || 0,
                                    ),
                                  },
                                  true,
                                )
                              }
                              className="w-10 bg-transparent text-right font-mono text-slate-800 focus:outline-none"
                            />
                          </label>
                        </div>
                      </>
                    )}
                  </div>

                  {/* 6. EFFECTS SECTION (GLASS, DROP SHADOW, INNER SHADOW, BLURS) */}
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-800">
                        Effects
                      </span>
                      <div className="flex items-center gap-1">
                        <select
                          aria-label="Add effect"
                          value=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            const newEff = createDefaultEffect(e.target.value);
                            const nextEffects = [
                              ...(selectedShape.effects || []),
                              newEff,
                            ];
                            updateSelectedShape({ effects: nextEffects }, true);
                            setActiveEffectId(newEff.id);
                          }}
                          className="bg-slate-100 hover:bg-sky-50 text-[11px] font-medium text-slate-700 rounded-md px-1.5 py-0.5 focus:outline-none cursor-pointer"
                        >
                          <option value="">+ Add Effect</option>
                          <option value="glass">Glass</option>
                          <option value="drop-shadow">Drop Shadow</option>
                          <option value="inner-shadow">Inner Shadow</option>
                          <option value="layer-blur">Layer Blur</option>
                          <option value="background-blur">
                            Background Blur
                          </option>
                        </select>
                      </div>
                    </div>

                    {(selectedShape.effects || []).length === 0 ? (
                      <div className="text-[11px] text-slate-400">
                        No active effects. Add Glass, Shadow, or Blur.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {(selectedShape.effects || []).map((eff) => {
                          const isOpen = activeEffectId === eff.id;
                          const labelMap = {
                            glass: "Glass",
                            "drop-shadow": "Drop Shadow",
                            "inner-shadow": "Inner Shadow",
                            "layer-blur": "Layer Blur",
                            "background-blur": "Background Blur",
                          };
                          return (
                            <div
                              key={eff.id}
                              onClick={() =>
                                setActiveEffectId(isOpen ? null : eff.id)
                              }
                              className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                                isOpen
                                  ? "bg-sky-50 text-sky-800 border border-sky-300 font-medium"
                                  : "bg-slate-100/80 text-slate-700 hover:bg-slate-100 border border-transparent"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-500" />
                                <span>{labelMap[eff.type] || eff.type}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateEffect(
                                      eff.id,
                                      { visible: !eff.visible },
                                      true,
                                    );
                                  }}
                                  className="p-0.5 rounded hover:bg-white text-slate-500"
                                >
                                  {eff.visible ? (
                                    <Eye className="w-3.5 h-3.5" />
                                  ) : (
                                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                                  )}
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const filtered = (
                                      selectedShape.effects || []
                                    ).filter((item) => item.id !== eff.id);
                                    updateSelectedShape(
                                      { effects: filtered },
                                      true,
                                    );
                                    if (activeEffectId === eff.id) {
                                      setActiveEffectId(null);
                                    }
                                  }}
                                  className="p-0.5 rounded hover:bg-white text-slate-500 hover:text-rose-500"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* 7. EXPORT SECTION (MATCHING FIGMA EXPORT PANEL) */}
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-800">
                    Export
                  </span>
                  <button
                    onClick={() => setDevModeOpen(true)}
                    className="text-[11px] font-medium text-sky-600 hover:text-sky-700"
                  >
                    View Code &lt;/&gt;
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(parseFloat(e.target.value))}
                    className="bg-slate-100 rounded-md px-2 py-1.5 text-xs font-medium text-slate-800 focus:outline-none"
                  >
                    <option value={1}>1x</option>
                    <option value={2}>2x</option>
                    <option value={3}>3x</option>
                  </select>
                  <select
                    value={exportExt}
                    onChange={(e) => setExportExt(e.target.value)}
                    className="bg-slate-100 rounded-md px-2 py-1.5 text-xs font-medium text-slate-800 focus:outline-none"
                  >
                    <option value="SVG">SVG</option>
                    <option value="JSX">React JSX</option>
                    <option value="PNG">PNG</option>
                  </select>
                </div>

                <button
                  onClick={() => handleExportAsset(exportExt, exportScale)}
                  className="w-full py-1.5 rounded-lg border border-slate-200 hover:border-sky-400 hover:bg-sky-50/60 text-xs font-semibold text-slate-800 transition-colors"
                >
                  Export {selectedShape ? selectedShape.name : frame.name}
                </button>

                <button
                  onClick={() => setExportPreviewOpen((v) => !v)}
                  className="flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                >
                  <span>{exportPreviewOpen ? "▾" : "▸"} Preview</span>
                </button>

                {exportPreviewOpen && (
                  <div className="p-2 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center">
                    <div
                      className="w-full max-h-32 overflow-hidden flex items-center justify-center"
                      dangerouslySetInnerHTML={{
                        __html: rawSVGCode.replace(
                          /<svg([^>]*)>/,
                          '<svg$1 style="max-width:100%;max-height:112px;width:auto;height:auto;">',
                        ),
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* ==================================================================== */}
      {/* IMPORT EXTERNAL SVG MODAL                                            */}
      {/* ==================================================================== */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-sky-500" />
                Import External SVG Markup
              </div>
              <button
                onClick={() => {
                  setImportModalOpen(false);
                  setImportError("");
                }}
                className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-500">
                Paste valid{" "}
                <code className="text-sky-600 font-semibold">&lt;svg&gt;</code>{" "}
                code containing rectangles, circles, ellipses, lines, polygons,
                or text to load them onto the artboard.
              </p>
              <textarea
                rows={7}
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder={`<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg">\n  <rect x="20" y="20" width="200" height="200" rx="32" fill="#0EA5E9" />\n  <circle cx="120" cy="120" r="52" fill="#FFFFFF" />\n</svg>`}
                className="w-full bg-slate-50 border border-slate-200 focus:border-sky-500 rounded-lg p-3 font-mono text-xs text-slate-900 focus:outline-none"
              />
              {importError && (
                <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                  {importError}
                </div>
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => {
                  setImportModalOpen(false);
                  setImportError("");
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmImport}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-600 text-white"
              >
                Load into Frame
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TOAST FEEDBACK BANNER                                                */}
      {/* ==================================================================== */}
      {toastMessage && (
        <div className="fixed bottom-18 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-slate-900 text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-lg">
          <Check className="w-3.5 h-3.5 text-sky-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState("editor");

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <div className={mode === "editor" ? "block" : "hidden"}>
        <VectorForgeEditor
          isActive={mode === "editor"}
          onOpenPrototype={() => setMode("prototype")}
        />
      </div>
      <div className={mode === "prototype" ? "block" : "hidden"}>
        <PrototypeStudio
          isActive={mode === "prototype"}
          onReturn={() => setMode("editor")}
        />
      </div>
    </div>
  );
}
