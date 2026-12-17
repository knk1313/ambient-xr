/**
 * Service Worker（scripts/offline/service-worker.js）を登録し、2回目からは通信がなくても起動できるようにする。
 * Service Worker はビルドのときに作るので、開発サーバーでは呼ばない
 */
export async function enableOffline(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const show = createStatus();
  try {
    const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    // 容量が足りなくなったときに、ブラウザーに消されにくくする。断られても動作は変わらない
    void navigator.storage?.persist?.().catch(() => {});
    if (registration.active == null) {
      show('オフライン用に保存しています…');
      await installed(registration);
    }
    show('オフラインで使えます');
  } catch (error) {
    console.warn('[offline] 保存できなかった', error);
    show('オフライン用の保存に失敗しました。開き直すと続きから保存します');
  }
}

/** 初めての保存が終わるまで待つ。途中で失敗すると Service Worker は redundant になる */
function installed(registration: ServiceWorkerRegistration): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = registration.installing ?? registration.waiting;
    if (worker == null) return resolve();
    const check = () => {
      if (worker.state === 'activated') resolve();
      else if (worker.state === 'redundant') reject(new Error('Service Worker のインストールに失敗した'));
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

/** VR に入る前のページの左下に、保存の状態を出す。操作の邪魔をしないよう、ポインターは素通しする */
function createStatus(): (text: string) => void {
  const status = document.createElement('div');
  status.id = 'offline-status';
  status.setAttribute('role', 'status');
  status.style.cssText =
    'position:fixed;left:16px;bottom:16px;z-index:1;padding:8px 12px;border-radius:8px;' +
    'background:rgba(14,26,36,.8);color:#fff;font:14px/1.5 system-ui,sans-serif;pointer-events:none';
  document.body.append(status);
  return (text) => {
    status.textContent = text;
  };
}
