// 操作の UI の状態と、今の場所・天気を返す
export default async function run({ frame, page }) {
  return (frame ?? page).evaluate(() => ({
    ui: window.ambient.ui(),
    selection: { place: window.ambient.state().place, weather: window.ambient.state().weather },
  }));
}
