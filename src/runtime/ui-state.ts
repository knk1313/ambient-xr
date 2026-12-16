/**
 * 操作の UI の今の状態。SelectorSystem と HintSystem が書き、開発用の関数（window.ambient.ui()）が読む。
 * 自動の確かめで、パネルが開いているかや、ボタンの位置を知るために使う
 */
export const uiState = {
  selectorOpen: false,
  hint: 'waiting' as 'waiting' | 'showing' | 'hiding' | 'done',
  /** パネルを開いたときの、各ボタンのワールド座標（m） */
  buttons: {} as Record<string, [number, number, number]>,
  /** 空をつかんで時刻を回している間 true（SkyGrabSystem） */
  skyGrab: false,
  /** 空をつかんでいる間に札に出している時刻（「18:40」） */
  skyGrabHour: '',
  /** 体験の始まりから、手に当たった雨粒の数（RainCatchSystem） */
  rainHits: 0,
  /** 体（XR の原点）の位置（m）。スティックで歩くと変わる（MoveSystem） */
  position: [0, 0, 0] as [number, number, number],
  /** LOD で近景と遠景に振り分けた木と茂みの数（TreeLodSystem） */
  lod: { near: 0, far: 0 },
  /** 手が水に入った回数（HandTouchSystem） */
  waterTouches: 0,
  /** 呼吸に合わせた風の強まり（0〜1、BreathSystem） */
  breathGust: 0,
  /** 小石が水面で跳ねた回数と、沈んだ回数（PebbleSystem） */
  pebbleSkips: 0,
  pebbleSinks: 0,
  /** 最後に沈んだ石の位置（m） */
  pebbleSinkAt: [0, 0, 0] as [number, number, number],
};
