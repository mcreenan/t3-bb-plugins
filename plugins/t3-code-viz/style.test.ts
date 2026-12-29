import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageProblems } from './style.js';

const css = (rule: string) => pageProblems(`<style>${rule}</style><main>Chart</main>`, false);

test('a page drawn from theme variables passes', () => {
  assert.deepEqual(pageProblems(`<style>
    :root{--ink:var(--foreground,CanvasText);--pre:color-mix(in srgb,var(--chart-1,light-dark(#5650ab,#afa9ff)) 78%,var(--ink));--mono:var(--font-mono,ui-monospace,monospace)}
    body{font:14px/1.45 var(--font-sans,system-ui,sans-serif);background:url("red.png#fff")}
    h1{font:600 clamp(21px, 3.5vw, 26px)/1.2 var(--mono);color:color-mix(in oklch, var(--primary) 20%, transparent)}
    .grey-row{box-shadow:0 1px 2px rgb(0 0 0 / 20%);border:1px solid var(--border);animation:red 1s}
  </style><p style="color:var(--muted-foreground)">Text</p><svg><path fill="none" stroke="currentColor"/></svg>
  <script>document.querySelector('#fade').style.color='var(--chart-2)'</script>`, false), []);
});

test('fixed colors are found in CSS, attributes and scripts', () => {
  for (const rule of ['a{color:#172849}', ':root{--navy:#172849}', 'a{background:white}', 'a{border:1px solid rgb(1 2 3)}', 'a{color:var(--mine, #fff)}', '@media (width>1px){a{fill:hsl(1 2% 3%)}}']) {
    assert.equal(css(rule).length, 1, rule);
  }
  assert.equal(pageProblems('<p style="color:red">x</p>', false).length, 1);
  assert.equal(pageProblems('<svg><rect fill="#6357f2"/></svg>', false).length, 1);
  assert.equal(pageProblems('<script>const line="#6357f2"</script>', false).length, 1);
});

test('own fonts and replaced theme variables are found', () => {
  for (const rule of ['a{font-family:"Inter",sans-serif}', 'a{font:500 14px/1.2 Georgia}', 'a{font:14px "JetBrains Mono",monospace}', ':root{--display:"Montserrat",sans-serif}', 'body{--card:var(--background)}']) {
    assert.equal(css(rule).length, 1, rule);
  }
});

test('viewport heights are rejected even when the page may use its own colors', () => {
  for (const rule of ['main{min-height:100vh}', 'main{height:calc(100dvh - 10px)}', 'main{width:50vmax}']) {
    assert.equal(pageProblems(`<style>${rule}</style>`, true).length, 1, rule);
  }
  assert.deepEqual(pageProblems('<style>main{width:50vw;background:#fff;font-family:Inter}</style>', true), []);
});
