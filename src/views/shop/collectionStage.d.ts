export type SceneKind = 'lamp' | 'compass' | 'glass'
export interface Stage {
  draw(
    kind: SceneKind,
    separation: number,
    turn: number,
    lit: boolean,
    effect: number,
    detail: boolean,
    pitch: number,
    zoom: number,
  ): number | undefined
  dispose(): void
}
export function createStage(canvas: HTMLCanvasElement, onLost: () => void): Stage
export function sky(canvas: HTMLCanvasElement, kind: SceneKind): void
