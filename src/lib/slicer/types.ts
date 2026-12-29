/** Triángulos sueltos en milímetros: 9 números por triángulo, con Z hacia arriba. */
export type Triangles = Float32Array;

export interface PrintProfile {
  /** Altura de capa en mm. */
  layerHeight: number;
  topLayers: number;
  bottomLayers: number;
  /** Aceleraciones en mm/s². */
  acceleration: number;
  outerWallAcceleration: number;
  infillPattern: "grid" | "gyroid";
  /** Ángulo desde la horizontal por debajo del cual hace falta soporte. */
  supportAngle: number;
  /** Velocidades en mm/s. */
  speeds: {
    outerWall: number;
    innerWall: number;
    sparseInfill: number;
    solidInfill: number;
  };
}

export interface PrinterProfile {
  /** Diámetro de la boquilla en mm. */
  nozzle: number;
  firstLayerHeight: number;
  walls: number;
  outerWallWidth: number;
  lineWidth: number;
  /** mm/s² */
  firstLayerAcceleration: number;
  /** Cambio brusco de velocidad admitido en una esquina, en mm/s. */
  jerk: number;
  firstLayerSpeed: number;
  firstLayerInfillSpeed: number;
  travelSpeed: number;
  travelAcceleration: number;
  /** Segundos que añade cada retracción con salto en Z. */
  retractionSeconds: number;
  /** Purga y arranque de cada impresión. */
  startSeconds: number;
  startGrams: number;
  bridgeSpeed: number;
  /** Velocidad de la pared según cuánta línea queda en el aire: 25-50 %, 50-75 % y más. */
  overhangSpeeds: [number, number, number];
  supports: {
    enabled: boolean;
    /** mm/s */
    speed: number;
  };
  /** Corrección final por si la impresora real va más lenta o más rápida. */
  timeFactor: number;
}

export interface MaterialProfile {
  /** g/cm³ */
  density: number;
  /** mm³/s que puede fundir la boquilla. */
  maxFlow: number;
  /** Segundos mínimos por capa para que enfríe. */
  minLayerSeconds: number;
  flowRatio: number;
}

export interface SliceEstimate {
  seconds: number;
  grams: number;
  supportGrams: number;
  layers: number;
}
