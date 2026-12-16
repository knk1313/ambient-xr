/**
 * API から受け取った音をためて、出力の標本化周波数に変えながら読み出すリングバッファー（Issue #15）。
 *
 * AudioWorklet の中（stream-worklet.ts）で使う。Web Audio に依存しないので、Node でテストできる。
 * 受け取る音は 24kHz、出力は AudioContext の周波数（Quest では 48kHz）なので、線形補間で変える。
 * 自然音は雑音に近く、線形補間で出る高い周波数の誤差は聞き分けられない
 */

export class StreamBuffer {
  private readonly data: Float32Array[];
  private readonly capacity: number;
  private writeIndex = 0;
  private readIndex = 0;
  private count = 0;
  /** 読み出し位置の、readIndex からの端数（0〜1） */
  private frac = 0;
  /** ためている途中か。足りなくなったら、startSamples だけたまるまで鳴らさない */
  private priming = true;
  /** 足りなくて無音にした回数 */
  underruns = 0;

  constructor(
    readonly channels: number,
    capacitySamples: number,
    private readonly startSamples: number,
  ) {
    this.capacity = capacitySamples;
    this.data = Array.from({ length: channels }, () => new Float32Array(capacitySamples));
  }

  /** たまっている標本の数（受け取った音の周波数で数える） */
  get available(): number {
    return this.count;
  }

  /**
   * チャネルの順に並んだ音（planar）を足す。入りきらない分は捨て、足した標本の数を返す。
   * 受け手が残りの量を見て頼むので、ふつうは溢れない
   */
  push(planar: Float32Array): number {
    const samples = Math.floor(planar.length / this.channels);
    const n = Math.min(samples, this.capacity - this.count);
    for (let c = 0; c < this.channels; c += 1) {
      const src = c * samples;
      const dst = this.data[c];
      for (let i = 0; i < n; i += 1) dst[(this.writeIndex + i) % this.capacity] = planar[src + i];
    }
    this.writeIndex = (this.writeIndex + n) % this.capacity;
    this.count += n;
    return n;
  }

  /**
   * outputs のチャネルに frames 個ずつ書く。step は、出力の1標本あたりに進む受け取った音の標本の数
   * （受け取った周波数 ÷ 出力の周波数）。足りないときは無音を書き、たまるまで待つ
   */
  read(outputs: Float32Array[], frames: number, step: number): void {
    if (this.priming && this.count >= this.startSamples) this.priming = false;
    // 補間に次の標本も使うので、最後の出力の位置より1つ先まで要る
    const needed = Math.ceil(this.frac + (frames - 1) * step) + 2;
    if (this.priming || this.count < needed) {
      if (!this.priming) {
        this.underruns += 1;
        this.priming = true;
      }
      for (const out of outputs) out.fill(0, 0, frames);
      return;
    }
    for (let c = 0; c < outputs.length; c += 1) {
      const out = outputs[c];
      const src = this.data[Math.min(c, this.channels - 1)];
      let pos = this.frac;
      for (let i = 0; i < frames; i += 1) {
        const k = Math.floor(pos);
        const t = pos - k;
        const a = src[(this.readIndex + k) % this.capacity];
        const b = src[(this.readIndex + k + 1) % this.capacity];
        out[i] = a + (b - a) * t;
        pos += step;
      }
    }
    const advanced = this.frac + frames * step;
    const whole = Math.floor(advanced);
    this.frac = advanced - whole;
    this.readIndex = (this.readIndex + whole) % this.capacity;
    this.count -= whole;
  }
}
