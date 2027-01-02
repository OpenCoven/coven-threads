// Use the locked CLI's renderer for both formats. Load the same font before
// Mermaid measures labels and embed it in the standalone SVG for print.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { CONFIG_PATH, sources } from './build-theme.mjs';

const deck = createRequire(new URL('../../slides/community-explainer/package.json', import.meta.url));
const cli = deck.resolve('@mermaid-js/mermaid-cli');
const { renderMermaid } = await import(pathToFileURL(cli));
const { default: puppeteer } = await import(pathToFileURL(createRequire(cli).resolve('puppeteer')));
const fonts = new URL('../../website/assets/fonts/', import.meta.url);
const inter = await readFile(new URL('inter-normal-latin.woff2', fonts), 'base64');
const license = await readFile(new URL('inter-OFL.txt', fonts), 'utf8');
const font = `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${inter}) format("woff2")}`;
const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
const browser = await puppeteer.launch({ executablePath: process.argv[2], args: ['--no-sandbox'] });
try {
  const context = {
    async newPage() {
      const page = await browser.newPage();
      // The CLI awaits document.fonts before rendering. Its myCSS option
      // alone is too late, since it runs after graph layout.
      await page.evaluateOnNewDocument(css => {
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = css;
          document.head.append(style);
        }, { once: true });
      }, font);
      return page;
    }
  };
  console.log(await browser.version());
  for (const source of sources()) {
    const definition = await readFile(source.path,'utf8');
    for (const format of ['svg','png']) {
      const { data } = await renderMermaid(context, definition, format, {
        mermaidConfig: config, backgroundColor: 'transparent',
        viewport: { width: 1280, height: 1024, deviceScaleFactor: format === 'png' ? 2 : 1 },
        myCSS: format === 'svg' ? `/* ${license.trim()} */\n${font}` : undefined
      });
      const file = new URL(source.name.replace(/\.mmd$/, '.' + format), import.meta.url);
      await writeFile(file, data);
      console.log(`${source.name} → ${format} (${data.length} bytes)`);
    }
  }
} finally {
  await browser.close();
}
