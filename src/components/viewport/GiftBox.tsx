import * as T from "three";
import { useEffect, useMemo } from "react";
import { CharacterConfig } from "../../types/config";
/**
 * Gift packaging around the figure: a card box with a die-cut window, a clear
 * film, a printed header with the recipient's name and a message strip.
 * Preview only (it is packaging, not print geometry). Viewport coordinates:
 * millimeters, Y up, front +Z, the plinth standing on y = 0.
 */
export const BOX_HEIGHT = 140;
const WINDOW = { bottom: 13, top: 103, inset: 9, radius: 9 };
export function boxSize(c: CharacterConfig) {
  const plinth = c.keychain.enabled ? 34 : c.base.diameter;
  return {
    w: Math.max(84, plinth + 28),
    d: Math.max(64, plinth + 14),
    h: BOX_HEIGHT,
  };
}
type Box = CharacterConfig["giftBox"];
const PX = 10; // canvas pixels per millimeter
function luminance(hex: string) {
  const c = new T.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}
function shade(hex: string, t: number) {
  const c = new T.Color(hex);
  return "#" + c.lerp(new T.Color(t > 0 ? "#ffffff" : "#000000"), Math.abs(t)).getHexString();
}
/** Deterministic pseudo-random sequence, so a pattern never jumps. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2,
      rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}
function heart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.4, y, x - r * 0.9, y - r * 1.1, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.9, y - r * 1.1, x + r * 1.4, y, x, y + r * 0.9);
  ctx.fill();
}
function pattern(
  ctx: CanvasRenderingContext2D,
  box: Box,
  w: number,
  h: number,
  ink: string,
  alpha: number,
) {
  const rand = rng(97);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (box.design === "stripes") {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 26;
    for (let x = -h; x < w + h; x += 70) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h, h);
      ctx.stroke();
    }
  } else if (box.design !== "classic") {
    const palette = [ink, shade(box.color, 0.55), shade(box.color, -0.25)];
    const n = Math.round((w * h) / 9000);
    for (let i = 0; i < n; i++) {
      const x = rand() * w,
        y = rand() * h,
        r = 6 + rand() * 9;
      ctx.fillStyle = palette[i % palette.length];
      if (box.design === "stars") star(ctx, x, y, r * 1.3);
      else if (box.design === "hearts") heart(ctx, x, y, r * 1.1);
      else {
        // Confetti: dots and little tilted bars.
        if (i % 3) {
          ctx.beginPath();
          ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rand() * Math.PI);
          ctx.fillRect(-r, -r * 0.3, r * 2, r * 0.6);
          ctx.restore();
        }
      }
    }
  }
  ctx.restore();
}
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  max: number,
  width: number,
) {
  let size = max;
  ctx.font = font(size);
  while (size > 18 && ctx.measureText(text).width > width) {
    size -= 4;
    ctx.font = font(size);
  }
  return size;
}
function frontCanvas(box: Box, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w * PX;
  canvas.height = h * PX;
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width,
    H = canvas.height,
    dark = luminance(box.color) < 0.42,
    ink = dark ? "#fbf6ec" : "#33302b",
    soft = dark ? shade(box.color, 0.25) : shade(box.color, -0.12);
  ctx.fillStyle = box.color;
  ctx.fillRect(0, 0, W, H);
  pattern(ctx, box, W, H, soft, box.design === "classic" ? 0 : 0.55);
  const winTop = (h - WINDOW.top) * PX,
    winBottom = (h - WINDOW.bottom) * PX,
    inset = WINDOW.inset * PX;
  // Header band behind the name, and a quiet strip for the message.
  ctx.fillStyle = dark ? shade(box.color, -0.18) : shade(box.color, 0.45);
  roundRect(ctx, inset * 0.6, 36, W - inset * 1.2, winTop - 70, 40);
  ctx.fill();
  if (box.design === "classic") {
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 4;
    roundRect(ctx, 26, 26, W - 52, H - 52, 34);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Die-cut window edge (the hole itself is in the geometry).
  ctx.strokeStyle = dark ? shade(box.color, 0.4) : "#fffdf7";
  ctx.lineWidth = 14;
  roundRect(ctx, inset, winTop, W - 2 * inset, winBottom - winTop, WINDOW.radius * PX);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 34px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
  ctx.globalAlpha = 0.75;
  ctx.fillText("C H I B I   S T U D I O", W / 2, 92);
  ctx.globalAlpha = 1;
  const name = box.name.trim() || "Just for you";
  const size = fitText(
    ctx,
    name,
    (s) => `italic ${s}px Georgia, "Times New Roman", serif`,
    150,
    W - inset * 2.6,
  );
  ctx.fillText(name, W / 2, 92 + 40 + size * 0.55);
  ctx.font = `500 26px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
  ctx.globalAlpha = 0.7;
  ctx.fillText("✦  a one-of-a-kind little figure  ✦", W / 2, winTop - 58);
  ctx.globalAlpha = 1;
  const message = box.message.trim();
  if (message) {
    fitText(
      ctx,
      message,
      (s) => `italic ${s}px Georgia, "Times New Roman", serif`,
      48,
      W - inset * 2,
    );
    ctx.fillText(message, W / 2, winBottom + (H - winBottom) / 2);
  }
  return canvas;
}
function backCanvas(box: Box, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w * 6;
  canvas.height = h * 6;
  const ctx = canvas.getContext("2d")!;
  const dark = luminance(box.color) < 0.42;
  ctx.fillStyle = dark ? shade(box.color, 0.1) : shade(box.color, 0.55);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  pattern(ctx, box, canvas.width, canvas.height, shade(box.color, dark ? 0.3 : 0.05), 0.35);
  return canvas;
}
/** Panel with the window cut out; UVs span the whole panel for the artwork. */
function frontPanel(w: number, h: number) {
  const s = new T.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  const hole = new T.Path();
  const x = w / 2 - WINDOW.inset,
    r = WINDOW.radius;
  hole.moveTo(-x + r, WINDOW.bottom);
  hole.lineTo(x - r, WINDOW.bottom);
  hole.quadraticCurveTo(x, WINDOW.bottom, x, WINDOW.bottom + r);
  hole.lineTo(x, WINDOW.top - r);
  hole.quadraticCurveTo(x, WINDOW.top, x - r, WINDOW.top);
  hole.lineTo(-x + r, WINDOW.top);
  hole.quadraticCurveTo(-x, WINDOW.top, -x, WINDOW.top - r);
  hole.lineTo(-x, WINDOW.bottom + r);
  hole.quadraticCurveTo(-x, WINDOW.bottom, -x + r, WINDOW.bottom);
  s.holes.push(hole);
  const g = new T.ShapeGeometry(s, 12);
  const pos = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, (pos.getX(i) + w / 2) / w, pos.getY(i) / h);
  return g;
}
/** Hanger tab with a euro slot, as on a retail blister box. */
function hanger(w: number) {
  const s = new T.Shape();
  const half = Math.min(24, w / 3);
  s.moveTo(-half, 0);
  s.lineTo(half, 0);
  s.lineTo(half - 4, 14);
  s.quadraticCurveTo(half - 5, 16, half - 8, 16);
  s.lineTo(-half + 8, 16);
  s.quadraticCurveTo(-half + 5, 16, -half + 4, 14);
  s.closePath();
  const slot = new T.Path();
  slot.absellipse(0, 9, 7, 2.6, 0, Math.PI * 2, true);
  s.holes.push(slot);
  return new T.ShapeGeometry(s, 12);
}
export function GiftBox({ config }: { config: CharacterConfig }) {
  const box = config.giftBox;
  const { w, d, h } = boxSize(config);
  const front = useMemo(() => {
    const t = new T.CanvasTexture(frontCanvas(box, w, h));
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [box, w, h]);
  const back = useMemo(() => {
    const t = new T.CanvasTexture(backCanvas(box, w, h));
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }, [box, w, h]);
  const geometry = useMemo(
    () => ({ front: frontPanel(w, h), hanger: hanger(w) }),
    [w, h],
  );
  const inside = useMemo(() => {
    const dark = luminance(box.color) < 0.42;
    return dark ? shade(box.color, 0.12) : shade(box.color, 0.35);
  }, [box.color]);
  useEffect(() => () => front.dispose(), [front]);
  useEffect(() => () => back.dispose(), [back]);
  useEffect(
    () => () => {
      geometry.front.dispose();
      geometry.hanger.dispose();
    },
    [geometry],
  );
  const wall = 1.2;
  return (
    <group>
      {/* Back with its pattern, floor, top and sides. */}
      <mesh position={[0, h / 2, -d / 2]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={back} roughness={0.85} />
      </mesh>
      <mesh position={[0, -wall / 2, 0]} receiveShadow>
        <boxGeometry args={[w, wall, d]} />
        <meshStandardMaterial color={inside} roughness={0.9} />
      </mesh>
      <mesh position={[0, h + wall / 2, 0]}>
        <boxGeometry args={[w, wall, d]} />
        <meshStandardMaterial color={box.color} roughness={0.85} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * (w + wall)) / 2, h / 2, 0]}>
          <boxGeometry args={[wall, h + wall * 2, d]} />
          <meshStandardMaterial color={box.color} roughness={0.85} />
        </mesh>
      ))}
      <mesh geometry={geometry.front} position={[0, 0, d / 2]}>
        <meshStandardMaterial map={front} roughness={0.7} side={T.DoubleSide} />
      </mesh>
      {/* Clear film in the window. */}
      <mesh position={[0, (WINDOW.bottom + WINDOW.top) / 2, d / 2 - 0.6]}>
        <planeGeometry args={[w - 2 * WINDOW.inset, WINDOW.top - WINDOW.bottom]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.1}
          roughness={0.05}
          metalness={0}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={geometry.hanger} position={[0, h + wall, d / 2 - 0.6]}>
        <meshStandardMaterial color={box.color} roughness={0.8} side={T.DoubleSide} />
      </mesh>
    </group>
  );
}
