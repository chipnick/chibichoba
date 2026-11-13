import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows, Html } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { CharacterConfig } from "../../types/config";
import {
  createPreviewModel,
  PreviewModel,
  geometrySignature,
} from "../../preview/model";
function Figurine({ config }: { config: CharacterConfig }) {
  const [model, setModel] = useState<PreviewModel | null>(null);
  const [error, setError] = useState("");
  const signature = geometrySignature(config);
  const latest = useRef(config);
  latest.current = config;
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
    </group>
  ) : null;
}
function CameraRig({ view, reset }: { view: string; reset: number }) {
  const controls = useRef<OrbitImpl>(null);
  const { camera } = useThree();
  useEffect(() => {
    const points: Record<string, number[]> = {
      Studio: [70, 61, 179],
      Front: [0, 49, 190],
      Side: [190, 49, 0],
      Back: [0, 49, -190],
    };
    const p = points[view] || points.Studio;
    camera.position.set(p[0], p[1], p[2]);
    camera.lookAt(0, 45, 0);
    controls.current?.target.set(0, 45, 0);
    controls.current?.update();
  }, [view, camera, reset]);
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      minDistance={95}
      maxDistance={280}
      target={[0, 45, 0]}
      maxPolarAngle={Math.PI * 0.52}
      minPolarAngle={0.45}
      enableDamping
      enablePan={false}
    />
  );
}
export function Viewport({
  config,
  view,
  reset = 0,
}: {
  config: CharacterConfig;
  view: string;
  reset?: number;
}) {
  return (
    <Canvas
      shadows
      camera={{ position: [70, 61, 179], fov: 34, near: 0.1, far: 1000 }}
      dpr={[1, 1.8]}
      gl={{ antialias: true }}
    >
      <color attach="background" args={["#eeede5"]} />
      <ambientLight intensity={1.8} />
      <hemisphereLight args={["#fff6e6", "#b6bfa8", 1.1]} />
      <directionalLight
        position={[-60, 130, 100]}
        intensity={3.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-75}
        shadow-camera-right={75}
        shadow-camera-top={115}
        shadow-camera-bottom={-50}
        shadow-bias={-0.001}
      />
      <directionalLight position={[80, 90, -65]} intensity={2.3} />
      <Figurine config={config} />
      <ContactShadows
        position={[0, -0.25, 0]}
        opacity={0.28}
        scale={190}
        blur={2.8}
        far={120}
        resolution={256}
      />
      <CameraRig view={view} reset={reset} />
    </Canvas>
  );
}
