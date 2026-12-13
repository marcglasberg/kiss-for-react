import { KissAction } from '../../src';

/** Use as resetAction when no work is needed after reset. */
export class NoOpResetAction<St> extends KissAction<St> {
  reduce() { return null; }
}
