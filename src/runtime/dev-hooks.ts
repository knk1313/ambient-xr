import { CLOCK } from '../environment/config.js';
import { type UserSelection, wrapHour } from '../environment/state.js';
import { environment } from './environment.js';
import { uiState } from './ui-state.js';

/**
 * 開発中だけ、ブラウザーのコンソールや IWSDK の CLI から環境を変えられるようにする。
 * 操作の UI（#12）ができるまでの確認用
 *
 * 例：`ambient.select({ weather: 'rain' })`、`ambient.setHour(18)`
 */
export function installDevHooks(): void {
  const hooks = {
    select: (next: Partial<UserSelection>) => environment.select(next),
    /** 時刻を直接決める。経過時間を、12時から数えた秒数に置き換える */
    setHour: (hour: number) => environment.setElapsed(wrapHour(hour - CLOCK.startHour) * CLOCK.secondsPerHour),
    state: () => environment.state(),
    scene: () => environment.sceneParams(),
    /** 操作の UI の状態（パネルが開いているか、案内の段階、ボタンの位置） */
    ui: () => uiState,
  };
  (window as unknown as { ambient: typeof hooks }).ambient = hooks;
}
