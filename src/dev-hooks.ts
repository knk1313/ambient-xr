import { environment } from './environment-runtime.js';
import type { UserSelection } from './environment/state.js';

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
    setHour: (hour: number) => environment.setElapsed((((hour - 12) % 24) + 24) % 24 * 60),
    state: () => environment.state(),
    scene: () => environment.sceneParams(),
  };
  (window as unknown as { ambient: typeof hooks }).ambient = hooks;
}
