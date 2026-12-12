import { usePrintDecals } from "../../prints/PrintLayer";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows, Html } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { CharacterConfig } from "../../types/config";
import {
  createPreviewModel,
  PreviewModel,
  geometrySignature,
  applyFinish,
} from "../../preview/model";
import { levels } from "../../geometry/body";
import { companionAnchor } from "../../geometry/companion";
import type { Focus } from "../../presets/steps";
import { KeychainHardware } from "./KeychainHardware";
import { GiftBox, BOX_HEIGHT } from "./GiftBox";
/** Procedural studio reflections: no network, no HDR file. */
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new T.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const target = pmrem.fromScene(env, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.9;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
      env.dispose();
    };
  }, [gl, scene]);
  return null;
}
function Figurine({ config, glossy }: { config: CharacterConfig; glossy: boolean }) {
  const [model, setModel] = useState<PreviewModel | null>(null);
  const [error, setError] = useState("");
  const signature = geometrySignature(config);
  const latest = useRef(config);
  latest.current = config;
  const glossyRef = useRef(glossy);
  glossyRef.current = glossy;
  useEffect(() => {
    let live = true;
    let current: PreviewModel | undefined;
    setError("");
    createPreviewModel(config, "export")
      .then((result) => {
        if (!live) {
          result.dispose();
          return;
        }
        current = result;
        result.updateColors?.(latest.current);
        applyFinish(result.object, glossyRef.current);
        setModel(result);
      })
      .catch((error) => {
        if (live)
          setError(
            error instanceof Error
              ? error.message
              : "Component preview could not be loaded",
          );
      });
    return () => {
      live = false;
      current?.dispose();
    };
  }, [signature]);
  useEffect(() => {
    model?.updateColors?.(config);
  }, [config, model]);
  useEffect(() => {
    if (model) applyFinish(model.object, glossy);
  }, [glossy, model]);
  usePrintDecals(model?.object, config, model);
  if (error)
    return (
      <Html center>
        <div
          role="alert"
          style={{
            width: 230,
            background: "#fcfcf4",
            padding: 16,
            borderRadius: 8,
            color: "#865d42",
            fontSize: 12,
          }}
        >
          Preview unavailable: {error}
        </div>
      </Html>
    );
  return model ? (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <primitive object={model.object} dispose={null} />
      {config.keychain.enabled && model.keychainAnchor && (
        <KeychainHardware
          hardware={config.keychain.hardware}
          anchor={model.keychainAnchor}
        />
      )}
    </group>
  ) : null;
}
/** Where the camera looks for each step (viewport coordinates, Y up). */
function focusFrame(focus: Focus, c: CharacterConfig) {
  const l = levels(c);
  switch (focus) {
    case "head":
      return { x: 0, y: l.headZ + 3, distance: 108, lift: 0.04 };
    case "hair":
      return { x: 0, y: l.headZ + 6, distance: 122, lift: 0.1 };
    case "torso":
      return { x: 0, y: (l.waist + l.neck) / 2 + 2, distance: 128, lift: 0.06 };
    case "legs":
      return { x: 0, y: (l.floor + l.waist) / 2 - 2, distance: 128, lift: 0.08 };
    case "upper":
      return { x: 0, y: (l.waist + l.headZ) / 2 + 6, distance: 158, lift: 0.08 };
    case "companion": {
      if (c.companion.kind === "none" || c.keychain.enabled)
        return { x: 0, y: l.floor + 30, distance: 190, lift: 0.2 };
      const a = companionAnchor(c);
      return { x: a.x * 0.6, y: l.floor + 16, distance: 140, lift: 0.22 };
    }
    case "base":
      return { x: 0, y: l.floor + 16, distance: 168, lift: 0.3 };
    case "keychain":
      return c.keychain.enabled
        ? { x: 0, y: l.headZ + 4, distance: 175, lift: 0.08 }
        : { x: 0, y: 48, distance: 200, lift: 0.08 };
    case "box":
      return { x: 0, y: BOX_HEIGHT / 2 + 2, distance: 335, lift: 0.06 };
    default:
      return { x: 0, y: 45, distance: 193, lift: 0.08 };
  }
}
const directions: Record<string, [number, number, number]> = {
  Studio: [0.36, 0, 0.93],
  Front: [0, 0, 1],
  Side: [1, 0, 0],
  Back: [0, 0, -1],
};
function CameraRig({
  view,
  reset,
  focus,
  config,
}: {
  view: string;
  reset: number;
  focus: Focus;
  config: CharacterConfig;
}) {
  const controls = useRef<OrbitImpl>(null);
  const { camera, size } = useThree();
  const goal = useRef<{ position: T.Vector3; target: T.Vector3 } | null>(null);
  const frame = focusFrame(focus, config);
  // Framings are tuned for a ~0.8 (w/h) stage; back off on narrower ones so
  // the subject still fits across.
  const fit = Math.max(1, 0.8 / Math.max(0.2, size.width / Math.max(1, size.height)));
  const key = JSON.stringify(frame) + fit.toFixed(2);
  const reduceMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  useEffect(() => {
    const d = new T.Vector3(...(directions[view] ?? directions.Studio));
    d.y += frame.lift;
    d.normalize();
    const target = new T.Vector3(frame.x, frame.y, 0);
    goal.current = {
      target,
      position: target.clone().addScaledVector(d, frame.distance * fit),
    };
  }, [view, reset, key]);
  // Glide to the step's framing; any drag or zoom hands control back.
  useFrame((_, dt) => {
    const g = goal.current,
      c = controls.current;
    if (!g || !c) return;
    const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 5.5);
    camera.position.lerp(g.position, k);
    c.target.lerp(g.target, k);
    c.update();
    if (
      camera.position.distanceTo(g.position) < 0.2 &&
      c.target.distanceTo(g.target) < 0.05
    )
      goal.current = null;
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      minDistance={60}
      maxDistance={400}
      target={[0, 45, 0]}
      maxPolarAngle={Math.PI * 0.52}
      minPolarAngle={0.35}
      enableDamping
      enablePan={false}
      onStart={() => {
        goal.current = null;
      }}
    />
  );
}
export function Viewport({
  config,
  view,
  reset = 0,
  focus = "full",
  showBox = false,
  glossy = true,
}: {
  config: CharacterConfig;
  view: string;
  reset?: number;
  focus?: Focus;
  showBox?: boolean;
  glossy?: boolean;
}) {
  return (
    <Canvas
      shadows
      camera={{ position: [70, 61, 179], fov: 34, near: 0.1, far: 1500 }}
      dpr={[1, 1.8]}
      gl={{ antialias: true, toneMapping: T.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
    >
      <color attach="background" args={["#e9eef5"]} />
      <StudioEnvironment />
      <hemisphereLight args={["#ffffff", "#c9d3e0", 0.5]} />
      <directionalLight
        position={[-60, 130, 100]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-75}
        shadow-camera-right={75}
        shadow-camera-top={115}
        shadow-camera-bottom={-50}
        shadow-bias={-0.001}
      />
      <directionalLight position={[80, 90, -65]} intensity={1.6} color="#cfe0ff" />
      <Figurine config={config} glossy={glossy} />
      {showBox && <GiftBox config={config} />}
      <ContactShadows
        position={[0, showBox ? -1.5 : -0.25, 0]}
        opacity={0.28}
        scale={showBox ? 260 : 190}
        blur={2.8}
        far={120}
        resolution={256}
      />
      <CameraRig view={view} reset={reset} focus={focus} config={config} />
    </Canvas>
  );
}
