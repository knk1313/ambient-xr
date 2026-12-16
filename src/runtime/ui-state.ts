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
};
