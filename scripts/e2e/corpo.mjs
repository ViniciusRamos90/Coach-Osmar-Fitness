// Corpo: register a weight through the form and check the header, tabs and BMI.
import { chromium } from "playwright-core";
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "pt-BR" });
await ctx.addInitScript(() => localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify({ goal: "perder", challenge: "x", focus: "x", experience: "x", gym: "x", cardio: true, days: [0], time: "19:00", sex: "m", birth: "1990-01-01", heightCm: 175, weightKg: 80, targetKg: 76, completedAt: "2026-11-30T00:00:00Z" })));
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const check = (name, ok) => { console.log((ok ? "ok   " : "FAIL ") + name); if (!ok) process.exitCode = 1; };

await p.goto(base + "/corpo", { waitUntil: "networkidle" });
await p.getByRole("button", { name: "Registrar peso ou medidas" }).click();
await p.getByLabel("Peso (kg)").fill("78,5");
await p.getByRole("button", { name: "Salvar medidas" }).click();
await p.waitForTimeout(600);
const header = await p.locator("section").first().textContent();
check("cabeçalho mostra 78,5 kg", /78,5\s*kg/.test(header ?? ""));
check("meta 76 kg aparece", await p.getByText("76 kg").first().isVisible());
await p.screenshot({ path: `${out}/corpo-peso.png`, fullPage: true });
await p.getByRole("tab", { name: "Medidas" }).click();
await p.screenshot({ path: `${out}/corpo-medidas.png`, fullPage: true });
await p.getByRole("tab", { name: "Avançado" }).click();
check("IMC calculado (78,5 / 1,75²)", await p.getByText(/25,6 kg\/m²/).isVisible());
await p.screenshot({ path: `${out}/corpo-avancado.png`, fullPage: true });
// identidade visual: Saira nos títulos/números, Onest no texto, sem fontes do Google, menu flutuante com item ativo vinho
const look = await p.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Navegação principal"] a[data-status="active"]');
  return {
    h: getComputedStyle(document.querySelector("section p.num") ?? document.body).fontFamily,
    body: getComputedStyle(document.body).fontFamily,
    google: [...document.querySelectorAll("link")].some((l) => /fonts.googleapis/.test(l.href)),
    navActive: nav ? getComputedStyle(nav).backgroundColor : "",
  };
});
check("números em Saira", /Saira/.test(look.h));
check("texto em Onest", /Onest/.test(look.body));
check("sem fontes do Google", !look.google);
check("menu ativo em vinho", look.navActive === "rgb(125, 25, 25)");
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
