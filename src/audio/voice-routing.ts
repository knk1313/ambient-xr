/**
 * 鳴っていない点を、重い処理（HRTF）からいつ外すかの判断（ヘルスチェックの問題5）。
 *
 * 音量の目標が 0 のまま SILENCE_DISCONNECT_SECONDS たったら外す。目標が 0 より大きくなったら、すぐつなぎ直す。
 * つなぎ直すときは音量がまだ 0 で、そこから上がるので、音は途切れない。
 * Web Audio に依存しない。Node でテストできるようにするため
 */

/** 音量の目標が 0 になってから、HRTF の処理から外すまでの秒数。音量が下がりきるのを待つ */
export const SILENCE_DISCONNECT_SECONDS = 1;

export interface RoutingState {
  connected: boolean;
  /** 音量の目標が 0 になった時刻（秒）。0 でなければ null */
  silentSince: number | null;
}

/** 音量の目標 target と今の時刻 now から、次の状態を決める */
export function nextRouting(state: RoutingState, target: number, now: number): RoutingState {
  if (target > 0) return { connected: true, silentSince: null };
  const silentSince = state.silentSince ?? now;
  const connected = state.connected && now - silentSince < SILENCE_DISCONNECT_SECONDS;
  return { connected, silentSince };
}
