// マニフェストが読めるかを返す
export default async function run({ frame, page }) {
  return (frame ?? page).evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const res = await fetch(link.href);
    const manifest = await res.json();
    return {
      status: res.status,
      name: manifest.name,
      shortName: manifest.short_name,
      icons: manifest.icons.length,
      installedApp: 'getDigitalGoodsService' in window,
    };
  });
}
