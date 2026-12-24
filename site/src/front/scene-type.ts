import type { Part } from '../../../content/schema.ts';

/** The 3D platypus, as far as the words around it need to know. */
export interface Scene3D {
  /** Goes to a part, or back to the whole platypus. */
  look(part: Part | null): void;
  /** Shows what the part does. */
  act(part: Part): void;
  /** Where a part is on the stage, and whether it faces the visitor. */
  dotAt(part: Part): { x: number; y: number; shown: boolean };
  spin(turn: number, tilt: number): void;
  /** Called after every picture is drawn. */
  onFrame: () => void;
  stop(): void;
}
