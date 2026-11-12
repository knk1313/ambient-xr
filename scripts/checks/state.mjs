// 環境の状態を返す。例：{"select":{"weather":"rain"},"wait":4500}
import { applySteps, readInput } from './input.mjs';

export default async function run({ frame, page, workspaceRoot }) {
  const target = frame ?? page;
  await applySteps(target, await readInput(workspaceRoot));
  return target.evaluate(() => {
    const st = window.ambient.state();
    const sc = window.ambient.scene();
    const r = (v) => Math.round(v * 1000) / 1000;
    return {
      place: st.place,
      weather: st.weather,
      hour: r(st.hour),
      intensity: r(st.intensity),
      rain: r(sc.precipitation.amount),
      sunElevation: r(sc.sun.elevationDeg),
      sunIntensity: r(sc.sun.intensity),
      fog: r(sc.fogDensity),
      veil: r(window.ambient.veil()),
    };
  });
}
