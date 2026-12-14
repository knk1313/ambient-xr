/**
 * コントローラーを振動させる。ハンドトラッキングの手や、振動のない入力では何もしない。
 * WebXR のコントローラーは gamepad.hapticActuators の pulse で振動させる（Quest のブラウザーが対応している）
 */

type PulseActuator = { pulse?: (intensity: number, ms: number) => Promise<boolean> | boolean };

export function pulse(source: XRInputSource | undefined, intensity: number, ms: number): void {
  const gamepad = source?.gamepad as (Gamepad & { hapticActuators?: readonly PulseActuator[] }) | undefined;
  const actuator = gamepad?.hapticActuators?.[0];
  if (actuator?.pulse == null) return;
  try {
    const result = actuator.pulse(intensity, ms);
    if (result instanceof Promise) result.catch(() => {});
  } catch {
    // 振動に失敗しても、操作そのものは続ける
  }
}
