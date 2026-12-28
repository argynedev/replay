/** Scoped under .argr. Put into the mounted element, so a bundler needs no CSS handling. */
export const replayStyles = `
.argr{--bg:#07111c;--panel:#0b1a29;--line:#28394a;--text:#eaf3f9;--muted:#aec0d1;--mint:#86ffcd;--warn:#ffc176;--bad:#ff9b87;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;
  container-type:inline-size;box-sizing:border-box;width:100%;min-width:0;padding:16px;background:var(--bg);color:var(--text);
  font:15px/1.5 system-ui,sans-serif;text-align:left;overflow-wrap:anywhere;color-scheme:dark}
.argr *,.argr *::before,.argr *::after{box-sizing:border-box}
.argr h2,.argr h3,.argr h4{margin:0;line-height:1.25;color:var(--text)}
.argr h2{font-size:1.35rem}.argr h3{font-size:1.1rem;margin-bottom:8px}.argr h4{font-size:1rem}
.argr p{margin:4px 0}.argr ul,.argr ol{margin:0;padding:0;list-style:none}
.argr section,.argr details{margin-top:24px;border-top:1px solid var(--line);padding-top:16px}
.argr button,.argr input{font:inherit;color:inherit}
.argr button{background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:6px 12px;min-height:36px;cursor:pointer}
.argr button:hover:not([aria-disabled="true"]){border-color:var(--mint)}
.argr button[aria-disabled="true"]{opacity:.45;cursor:default}
.argr :focus-visible{outline:2px solid var(--mint);outline-offset:2px}
.argr .argr-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.argr .argr-sim{border:1px solid var(--warn);color:var(--warn);padding:6px 10px;margin:10px 0;font:13px/1.5 var(--mono)}
.argr .argr-muted{color:var(--muted)}
.argr .argr-flag:empty{display:none}
.argr .argr-problems{border:2px solid var(--bad);padding:12px}
.argr .argr-problems li{margin:4px 0}
.argr .argr-counts{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.argr .argr-counts li{background:var(--panel);border:1px solid var(--line);padding:6px 12px;min-width:104px}
.argr .argr-counts strong{display:block;font:600 1.3rem var(--mono);color:var(--mint)}
.argr .argr-shape{width:14px;height:14px;fill:var(--mint);flex:none;vertical-align:-2px;margin-right:6px}
.argr .argr-owlname{font:600 13px/1.6 var(--mono);color:var(--mint);white-space:nowrap}
.argr .argr-owlname small{color:var(--muted);font-weight:400;margin-left:6px}
.argr .argr-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.argr .argr-time{font:13px var(--mono);color:var(--muted)}
.argr input[type=range]{display:block;width:100%;margin:10px 0;accent-color:var(--mint)}
.argr .argr-map{border:1px solid var(--line);padding:6px 8px;background-color:var(--panel);
  background-image:linear-gradient(#89b0d118 1px,transparent 1px),linear-gradient(90deg,#89b0d118 1px,transparent 1px);background-size:28px 28px}
.argr .argr-lane{display:grid;grid-template-columns:11rem minmax(0,1fr);align-items:center;gap:8px;min-height:40px}
.argr .argr-track{position:relative;height:36px;margin:0 14px}
.argr .argr-track::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1px dashed #416174}
.argr .argr-head{position:absolute;top:0;bottom:0;width:1px;background:#86ffcd55}
.argr .argr-owl{position:absolute;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border:1px solid var(--mint);border-radius:50%;
  display:flex;align-items:center;justify-content:center;background:#0b1a29;pointer-events:none;transition:left .3s linear}
.argr .argr-owl .argr-shape{margin:0}
.argr .argr-mark{position:absolute;top:50%;width:26px;height:26px;min-height:26px;margin:-13px 0 0 -13px;padding:0;border:0;background:none;
  display:flex;align-items:center;justify-content:center;z-index:1}
.argr .argr-mark .argr-shape{margin:0}
.argr .argr-mark.argr-upcoming .argr-shape{fill:none;stroke:var(--muted);stroke-width:2}
.argr .argr-events>li{border-left:2px solid var(--mint);padding:4px 0 8px 12px;margin-bottom:8px}
.argr .argr-events>li.argr-upcoming{border-left:2px dashed var(--line);color:var(--muted)}
.argr .argr-events>li.argr-current{background:var(--panel)}
.argr .argr-finding{display:block;width:100%;text-align:left;margin-top:6px}
.argr .argr-finding span{display:block}
.argr .argr-meta{font:12px/1.6 var(--mono);color:var(--muted)}
.argr .argr-flag{color:var(--warn)}
.argr .argr-owlblock{margin-top:14px}
.argr .argr-debrief h4{margin-top:14px}
.argr .argr-debrief p{white-space:pre-wrap}
.argr summary{cursor:pointer;font-weight:600;min-height:28px}
.argr dialog{width:min(40rem,calc(100vw - 16px));max-width:none;max-height:calc(100vh - 16px);padding:0;border:1px solid var(--mint);
  border-radius:6px;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif;text-align:left}
.argr dialog[open]{display:flex;flex-direction:column;position:fixed;inset:0;margin:auto;height:fit-content;z-index:2147483647}
.argr dialog::backdrop{background:#020812cc}
.argr .argr-dialoghead{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--line)}
.argr .argr-dialoghead h3{margin:0;min-width:0}
.argr .argr-dialoghead button{flex:none;white-space:nowrap}
.argr .argr-dialogbody{overflow:auto;min-height:0;padding:14px 16px}
.argr dl{margin:0;display:grid;grid-template-columns:8rem minmax(0,1fr);gap:4px 12px}
.argr dt{color:var(--muted)}.argr dd{margin:0;white-space:pre-wrap}
.argr .argr-evidence{border:1px solid var(--line);padding:8px 10px;margin-top:8px}
.argr .argr-mono{font:13px/1.6 var(--mono)}
.argr.argr-still *{transition:none!important;animation:none!important;scroll-behavior:auto!important}
@container (max-width:520px){
  .argr .argr-lane{grid-template-columns:minmax(0,1fr);gap:0;padding:4px 0}
  .argr dl{grid-template-columns:minmax(0,1fr);gap:0}.argr dd{margin-bottom:8px}
  .argr .argr-counts li{min-width:0;flex:1 1 40%}
}
`
