/**
 * ブラウザーの中でモデルを動かす Worker（model-worker.ts）とのやり取りの形。
 * nature-audio-gen の API サーバーと同じ中身に、音ごとの id を足したもの
 */

export type WorkerRequest =
  | {
      type: 'open';
      id: number;
      sound: string;
      channels: number;
      seed: number;
      intensity: number;
      /** models.json と ONNX を置いたディレクトリの URL（/ で終わる） */
      modelsUrl: string;
      options: {
        chunkFrames: number;
        contextFrames: number;
        temperatureMin: number;
        temperatureMax: number;
        smoothingSeconds: number;
      };
    }
  | { type: 'need'; id: number; chunks: number }
  | { type: 'intensity'; id: number; value: number }
  | { type: 'close'; id: number };

export type WorkerResponse =
  | { type: 'format'; id: number; sample_rate: number; channels: number; chunk_samples: number }
  /** elapsed は、この区間の生成にかかった秒数 */
  | { type: 'chunk'; id: number; data: ArrayBuffer; elapsed: number }
  | { type: 'error'; id: number; message: string };
