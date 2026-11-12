/**
 * 選んだ場所のシーンを、霧に合わせて読み込む判断（Issue #9、#10）。PlaceSystem が毎フレーム呼ぶ。
 *
 * - 霧が最も濃くなる（切り替えの真ん中）まで待ってから読み込む
 * - 読み込んでいる間は、霧を最も濃いまま止めておく。読み込みが遅くても元の場所が見えない
 * - 読み込めなかったら RETRY_SECONDS 待って読み直す。MAX_ATTEMPTS 回だめなら、元の場所に戻す
 *
 * IWSDK に依存しない。シーンの読み込み（load）を差し替えて、Node でテストできるようにするため
 */

import type { EnvironmentController } from '../environment/controller.js';
import type { Place } from '../environment/state.js';

export const MAX_ATTEMPTS = 3;
export const RETRY_SECONDS = 2;

type Environment = Pick<
  EnvironmentController,
  'selection' | 'placeProgress' | 'holdPlaceChange' | 'cancelPlaceChange'
>;

export class PlaceLoader {
  private loadedPlace: Place;
  private loading = false;
  private attempts = 0;
  private waitBeforeRetry = 0;

  constructor(
    initial: Place,
    private readonly environment: Environment,
    private readonly load: (place: Place) => Promise<void>,
    private readonly onError: (place: Place, error: unknown) => void = () => {},
  ) {
    this.loadedPlace = initial;
  }

  /** 今読み込まれているシーンの場所 */
  get loaded(): Place {
    return this.loadedPlace;
  }

  update(deltaSeconds: number): void {
    if (this.loading) return;
    const wanted = this.environment.selection.place;
    if (wanted === this.loadedPlace) {
      this.attempts = 0;
      return;
    }
    if (this.waitBeforeRetry > 0) {
      this.waitBeforeRetry -= deltaSeconds;
      if (this.waitBeforeRetry > 0) return;
    }
    // 霧が最も濃くなるまで待つ。切り替えの途中でなければ（開発中の直接の変更など）すぐに読み込む
    const progress = this.environment.placeProgress();
    if (progress != null && progress < 0.5) return;

    this.loading = true;
    this.attempts += 1;
    this.environment.holdPlaceChange(true);
    this.load(wanted)
      .then(() => {
        this.loadedPlace = wanted;
        this.attempts = 0;
        this.environment.holdPlaceChange(false);
      })
      .catch((error: unknown) => {
        this.onError(wanted, error);
        if (this.attempts >= MAX_ATTEMPTS) {
          this.attempts = 0;
          this.environment.cancelPlaceChange(this.loadedPlace);
        } else {
          this.waitBeforeRetry = RETRY_SECONDS;
        }
      })
      .finally(() => {
        this.loading = false;
      });
  }
}
