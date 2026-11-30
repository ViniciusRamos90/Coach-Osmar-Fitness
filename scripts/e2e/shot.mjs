// Mobile screenshot + error checker. Usage: node shot.mjs <baseUrl> <outDir> [route ...]
import { chromium } from "playwright-core";
import fs from "node:fs";

const [base, out, ...only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ROUTES = only.length ? only : ["onboarding", "/hoje", "/treinos", "/atividades", "/rotinas", "/exercicios", "/corpo", "/perfil", "/explorar", "/treino"];

const anamnesis = {
  goal: "ganhar", challenge: "resultados", focus: "equilibrado", experience: "intermediario", gym: "academia", cardio: true,
  days: [0, 2, 4], time: "19:00", sex: "masculino", birth: "1990-01-01", heightCm: 175, weightKg: 80, targetKg: 76,
  completedAt: new Date().toISOString(),
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe" });
let problems = 0;
for (const r of ROUTES) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "pt-BR" });
  if (r !== "onboarding") {
    await ctx.addInitScript((a) => { localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify(a)); }, anamnesis);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push("PAGEERROR " + String(e).slice(0, 200)));
  await page.goto(base + (r === "onboarding" ? "/hoje" : r), { waitUntil: "networkidle", timeout: 60000 }).catch((e) => errors.push("GOTO " + e.message));
  await page.waitForTimeout(1500);
  const overflow = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const inScroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") return true; } return false; };
    const bad = [...document.querySelectorAll("body *")].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.right > w + 1 && !inScroller(el); })
      .slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} right=${Math.round(el.getBoundingClientRect().right)}`);
    return { scrollW: document.documentElement.scrollWidth, w, bad };
  });
  const name = r === "onboarding" ? "onboarding" : r.slice(1) || "root";
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  const flag = errors.length || overflow.scrollW > overflow.w || overflow.bad.length;
  if (flag) problems++;
  console.log(`${flag ? "PROBLEM" : "ok"} ${name}` + (errors.length ? `\n  errors: ${errors.join(" | ")}` : "") + (overflow.bad.length ? `\n  overflow(${overflow.scrollW}/${overflow.w}): ${overflow.bad.join(" ; ")}` : ""));
  await ctx.close();
}
await browser.close();
console.log(`done, ${problems} route(s) with problems`);
