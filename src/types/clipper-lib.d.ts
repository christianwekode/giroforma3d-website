declare module "clipper-lib" {
  export interface IntPoint {
    X: number;
    Y: number;
  }
  export type Path = IntPoint[];
  export type Paths = Path[];
  export enum ClipType {
    ctIntersection,
    ctUnion,
    ctDifference,
    ctXor,
  }
  export enum PolyType {
    ptSubject,
    ptClip,
  }
  export enum PolyFillType {
    pftEvenOdd,
    pftNonZero,
    pftPositive,
    pftNegative,
  }
  export enum JoinType {
    jtSquare,
    jtRound,
    jtMiter,
  }
  export enum EndType {
    etOpenSquare,
    etOpenRound,
    etOpenButt,
    etClosedLine,
    etClosedPolygon,
  }
  export class Clipper {
    constructor(options?: number);
    AddPaths(paths: Paths, type: PolyType, closed: boolean): boolean;
    Execute(op: ClipType, solution: Paths, subject: PolyFillType, clip: PolyFillType): boolean;
    static Area(path: Path): number;
    static Orientation(path: Path): boolean;
    /** 0 fuera, 1 dentro, -1 en el borde. */
    static PointInPolygon(point: IntPoint, path: Path): number;
    static CleanPolygons(paths: Paths, distance: number): Paths;
  }
  export class ClipperOffset {
    constructor(miterLimit?: number, arcTolerance?: number);
    AddPaths(paths: Paths, join: JoinType, end: EndType): void;
    Execute(solution: Paths, delta: number): void;
  }
  const ClipperLib: {
    Clipper: typeof Clipper;
    ClipperOffset: typeof ClipperOffset;
    ClipType: typeof ClipType;
    PolyType: typeof PolyType;
    PolyFillType: typeof PolyFillType;
    JoinType: typeof JoinType;
    EndType: typeof EndType;
  };
  export default ClipperLib;
}
