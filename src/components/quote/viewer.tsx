"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { FitIcon, MinusIcon, PlusIcon, RotateIcon } from "@/components/ui/icons";
import type { Triangles } from "@/lib/slicer/types";
import { ModelScene } from "./model-scene";

interface ViewerProps {
  beds: Triangles[];
  color: string;
  bedSize: [number, number];
  label: string;
  /** Qué decir si el navegador no puede con el 3D. */
  unsupported: string;
  /** Recibe una función que hace una foto de la pieza, para los correos. */
  onReady?: (snapshot: () => Promise<Blob | null>) => void;
}

const ZOOM_STEP = 1.25;
const KEY_ANGLE = Math.PI / 12;

export default function Viewer({ beds, color, bedSize, label, unsupported, onReady }: ViewerProps) {
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<ModelScene | null>(null);
  const firstColor = useRef(color);
  const [failed, setFailed] = useState(false);
  const [width, depth] = bedSize;

  useEffect(() => {
    try {
      scene.current = new ModelScene(container.current!, beds, firstColor.current, [width, depth]);
    } catch (error) {
      console.warn("No se ha podido abrir el visor 3D:", error);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- solo se sabe si hay WebGL al intentar usarlo
      setFailed(true);
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [beds, width, depth]);

  useEffect(() => {
    onReady?.(() => scene.current?.snapshot() ?? Promise.resolve(null));
  }, [onReady]);

  useEffect(() => {
    firstColor.current = color;
    scene.current?.setColor(color);
  }, [color]);

  const onKeyDown = (event: KeyboardEvent) => {
    const actions: Record<string, () => void> = {
      ArrowLeft: () => scene.current?.rotate(-KEY_ANGLE),
      ArrowRight: () => scene.current?.rotate(KEY_ANGLE),
      "+": () => scene.current?.zoom(ZOOM_STEP),
      "-": () => scene.current?.zoom(1 / ZOOM_STEP),
    };
    if (!actions[event.key]) return;
    event.preventDefault();
    actions[event.key]();
  };

  if (failed) {
    return (
      <p className="type-body absolute inset-0 flex items-center justify-center p-12 text-center text-muted">
        {unsupported}
      </p>
    );
  }

  return (
    <>
      <div
        ref={container}
        role="img"
        aria-label={`${label} en 3D. Usa las flechas para girarlo.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="absolute inset-0 cursor-grab rounded-[inherit] -outline-offset-2 active:cursor-grabbing [&>canvas]:block"
      />
      <div className="absolute inset-x-0 bottom-6 flex justify-center gap-2">
        <ViewerButton label="Girar la vista" onClick={() => scene.current?.rotate()}>
          <RotateIcon />
        </ViewerButton>
        <ViewerButton label="Alejar" onClick={() => scene.current?.zoom(1 / ZOOM_STEP)}>
          <MinusIcon />
        </ViewerButton>
        <ViewerButton label="Acercar" onClick={() => scene.current?.zoom(ZOOM_STEP)}>
          <PlusIcon />
        </ViewerButton>
        <ViewerButton label="Ver todo" onClick={() => scene.current?.fit()}>
          <FitIcon />
        </ViewerButton>
      </div>
    </>
  );
}

function ViewerButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full bg-white transition-colors hover:bg-hover"
    >
      {children}
    </button>
  );
}
