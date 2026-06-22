#!/usr/bin/env node
// Pomodoro Focus Timer — corre con: node timer.js

import { createWriteStream, existsSync, readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import readline from 'readline';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOG_FILE = join(__dirname, 'sessions.json');

// ── Configuración ──────────────────────────────────────────────
const CONFIG = {
  focus:       25 * 60,   // segundos
  shortBreak:   5 * 60,
  longBreak:   15 * 60,
  sessionsBeforeLong: 4,
};

// ── Colores ANSI ───────────────────────────────────────────────
const C = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  cyan:   '\x1b[36m',
  gray:   '\x1b[90m',
  bgRed:  '\x1b[41m',
  bgGreen:'\x1b[42m',
  bgBlue: '\x1b[44m',
};

// ── Sonido por consola (beep) ──────────────────────────────────
function beep(times = 3) {
  for (let i = 0; i < times; i++) {
    setTimeout(() => process.stdout.write('\x07'), i * 400);
  }
}

// ── Sesiones guardadas ─────────────────────────────────────────
function loadLog() {
  if (!existsSync(LOG_FILE)) return [];
  try { return JSON.parse(readFileSync(LOG_FILE, 'utf8')); }
  catch { return []; }
}

function saveSession(type, minutes, task) {
  const log = loadLog();
  log.push({ date: new Date().toISOString(), type, minutes, task });
  writeFileSync(LOG_FILE, JSON.stringify(log, null, 2));
}

function showStats() {
  const log = loadLog();
  if (log.length === 0) {
    console.log(`${C.gray}  Aún no hay sesiones registradas.${C.reset}`);
    return;
  }
  const today = new Date().toDateString();
  const todaySessions = log.filter(s => new Date(s.date).toDateString() === today && s.type === 'focus');
  const totalMinutes = todaySessions.reduce((a, s) => a + s.minutes, 0);
  const streak = log.filter(s => s.type === 'focus').length;

  console.log(`\n${C.bold}${C.cyan}  📊 Estadísticas${C.reset}`);
  console.log(`${C.green}  Hoy:${C.reset}    ${todaySessions.length} pomodoros · ${totalMinutes} min enfocado`);
  console.log(`${C.yellow}  Racha:${C.reset}  ${streak} pomodoros totales`);

  if (todaySessions.length > 0) {
    console.log(`\n${C.gray}  Últimas tareas de hoy:${C.reset}`);
    todaySessions.slice(-3).forEach(s => {
      const t = new Date(s.date).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
      console.log(`  ${C.gray}${t}${C.reset}  ${s.task || '(sin nombre)'}`);
    });
  }
  console.log();
}

// ── Barra de progreso ──────────────────────────────────────────
function progressBar(elapsed, total, width = 30) {
  const pct = elapsed / total;
  const filled = Math.round(pct * width);
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
  const percent = Math.round(pct * 100).toString().padStart(3);
  return `[${bar}] ${percent}%`;
}

// ── Formato mm:ss ──────────────────────────────────────────────
function fmt(secs) {
  const m = Math.floor(secs / 60).toString().padStart(2, '0');
  const s = (secs % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// ── Pregunta en terminal ───────────────────────────────────────
function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(question, answer => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

// ── Cuenta regresiva ───────────────────────────────────────────
function runTimer(label, totalSecs, color) {
  return new Promise(resolve => {
    let elapsed = 0;
    const interval = setInterval(() => {
      elapsed++;
      const remaining = totalSecs - elapsed;

      const bar = progressBar(elapsed, totalSecs);
      const timeLeft = fmt(remaining);
      const line = `\r  ${color}${C.bold}${label}${C.reset}  ${timeLeft}  ${color}${bar}${C.reset}  `;
      process.stdout.write(line);

      if (elapsed >= totalSecs) {
        clearInterval(interval);
        process.stdout.write('\n');
        resolve();
      }
    }, 1000);

    // Permitir pausar con Ctrl+C limpiamente
    process.on('SIGINT', () => {
      clearInterval(interval);
      process.stdout.write('\n');
      console.log(`\n${C.yellow}  Sesión interrumpida.${C.reset}\n`);
      process.exit(0);
    });
  });
}

// ── Pantalla principal ─────────────────────────────────────────
function header() {
  console.clear();
  console.log(`\n${C.bold}${C.cyan}  🍅 FOCUS TIMER — Pomodoro${C.reset}`);
  console.log(`${C.gray}  ─────────────────────────────────────${C.reset}\n`);
}

// ── Main ───────────────────────────────────────────────────────
async function main() {
  header();
  showStats();

  console.log(`${C.bold}  ¿Qué quieres hacer?${C.reset}`);
  console.log(`  ${C.green}[1]${C.reset} Iniciar Pomodoro (${CONFIG.focus / 60} min)`);
  console.log(`  ${C.yellow}[2]${C.reset} Descanso corto (${CONFIG.shortBreak / 60} min)`);
  console.log(`  ${C.cyan}[3]${C.reset} Descanso largo (${CONFIG.longBreak / 60} min)`);
  console.log(`  ${C.gray}[4]${C.reset} Ver historial`);
  console.log(`  ${C.gray}[5]${C.reset} Salir\n`);

  const choice = await ask(`  ${C.bold}Opción:${C.reset} `);

  if (choice === '5') { console.log(`\n  Hasta luego 👋\n`); process.exit(0); }

  if (choice === '4') {
    header();
    const log = loadLog();
    if (log.length === 0) {
      console.log(`${C.gray}  Sin sesiones aún.\n${C.reset}`);
    } else {
      console.log(`${C.bold}${C.cyan}  📋 Historial completo${C.reset}\n`);
      log.slice(-10).reverse().forEach(s => {
        const d = new Date(s.date);
        const fecha = d.toLocaleDateString('es', { day: '2-digit', month: 'short' });
        const hora  = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
        const icon  = s.type === 'focus' ? '🍅' : '☕';
        console.log(`  ${icon} ${C.gray}${fecha} ${hora}${C.reset}  ${s.minutes}min  ${s.task || ''}`);
      });
      console.log();
    }
    await ask(`  ${C.gray}[Enter para volver]${C.reset} `);
    return main();
  }

  let label, totalSecs, color, type;

  if (choice === '1') {
    const task = await ask(`\n  ${C.bold}¿En qué vas a trabajar?${C.reset} (Enter para saltar) `);
    label = '🍅 FOCO'; totalSecs = CONFIG.focus; color = C.red; type = 'focus';
    console.log(`\n  ${C.green}¡Arrancamos! Mantén el foco 💪${C.reset}\n`);
    await runTimer(label, totalSecs, color);
    beep(3);
    saveSession(type, CONFIG.focus / 60, task);
    console.log(`\n  ${C.bold}${C.green}  ✅ ¡Pomodoro completado!${C.reset}\n`);
  } else if (choice === '2') {
    label = '☕ DESCANSO'; totalSecs = CONFIG.shortBreak; color = C.green; type = 'short';
    console.log(`\n  ${C.cyan}Relájate un momento 😌${C.reset}\n`);
    await runTimer(label, totalSecs, color);
    beep(2);
    saveSession(type, CONFIG.shortBreak / 60, '');
    console.log(`\n  ${C.bold}${C.cyan}  ☕ Descanso terminado.${C.reset}\n`);
  } else if (choice === '3') {
    label = '🌿 DESCANSO LARGO'; totalSecs = CONFIG.longBreak; color = C.cyan; type = 'long';
    console.log(`\n  ${C.cyan}Tómate tu tiempo, te lo ganaste 🌿${C.reset}\n`);
    await runTimer(label, totalSecs, color);
    beep(2);
    saveSession(type, CONFIG.longBreak / 60, '');
    console.log(`\n  ${C.bold}${C.cyan}  🌿 Descansaste bien.${C.reset}\n`);
  } else {
    console.log(`\n  ${C.yellow}  Opción no válida.${C.reset}\n`);
  }

  await ask(`  ${C.gray}[Enter para continuar]${C.reset} `);
  return main();
}

main();
