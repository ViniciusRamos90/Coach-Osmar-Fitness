// Navegador e aparelho dos testes, escolhidos por variável de ambiente:
//   ENGINE=chrome (padrão, Chrome instalado) | chromium | webkit (motor do Safari/iPhone) | firefox
//   DEVICE="iPhone SE" | "iPhone 15" | "Pixel 7" | "iPad Mini" | "desktop" (padrão: celular 390x844)
import { chromium, firefox, webkit, devices } from "playwright-core";

export const ENGINE = process.env.ENGINE ?? "chrome";
export const DEVICE = process.env.DEVICE ?? "";

export function launch() {
  if (ENGINE === "webkit") return webkit.launch();
  if (ENGINE === "firefox") return firefox.launch();
  if (ENGINE === "chromium") return chromium.launch();
  return chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe" });
}

/** Contexto de celular (ou do DEVICE pedido). Firefox não emula "isMobile": usa só a tela. */
export function mobileContext(browser, extra = {}) {
  let opts = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  if (DEVICE === "desktop") opts = { viewport: { width: 1366, height: 900 } };
  else if (DEVICE) {
    const d = devices[DEVICE];
    if (!d) throw new Error("Aparelho desconhecido: " + DEVICE);
    const { defaultBrowserType: _t, ...rest } = d;
    opts = rest;
  }
  if (ENGINE === "firefox") { delete opts.isMobile; delete opts.hasTouch; delete opts.userAgent; delete opts.deviceScaleFactor; }
  return browser.newContext({ locale: "pt-BR", ...opts, ...extra });
}

export function desktopContext(browser, extra = {}) {
  return browser.newContext({ locale: "pt-BR", viewport: { width: 1366, height: 900 }, ...extra });
}
