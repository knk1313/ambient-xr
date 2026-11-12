/**
 * 操作の UI の今の状態。SelectorSystem と HintSystem が書き、開発用の関数（window.ambient.ui()）が読む。
 * 自動の確かめで、パネルが開いているかや、ボタンの位置を知るために使う
 */
export const uiState = {
  selectorOpen: false,
  hint: 'waiting' as 'waiting' | 'showing' | 'hiding' | 'done',
  /** パネルを開いたときの、各ボタンのワールド座標（m） */
  buttons: {} as Record<string, [number, number, number]>,
};
