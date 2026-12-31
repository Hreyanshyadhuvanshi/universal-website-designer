export const baseCss = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--font-body);font-size:1.0625rem;line-height:1.65;padding-bottom:0}
img{max-width:100%;height:auto;display:block}
a{color:var(--link);text-underline-offset:.18em}
h1,h2,h3{font-family:var(--font-heading);font-weight:var(--heading-weight);text-transform:var(--heading-case);line-height:1.2;overflow-wrap:break-word}
:lang(hi) h1,:lang(hi) h2,:lang(hi) h3{line-height:1.4}
h2{font-size:clamp(1.75rem,3.6vw,2.75rem);margin:0 0 1rem;text-wrap:balance}
p{margin:0 0 1rem}
.wrap{width:min(100% - 2.5rem,74rem);margin-inline:auto}
.section{padding-block:var(--space)}
main>div+div>.section:not([class*=tone-]):not(.cta-band):not(.pagehead){padding-top:calc(var(--space) * .45)}
main>div:has(>.section:not([class*=tone-]):not(.cta-band):not(.pagehead):not(.hero))+div>.section:not([class*=tone-]):not(.cta-band){padding-top:0}
.tone-surface{background:var(--surface)}
.tone-primary{background:var(--primary);color:var(--on-primary)}
.tone-primary .muted,.tone-primary .lead,.tone-primary .eyebrow,.tone-primary a:not(.btn),.tone-primary .steps li::before{color:var(--on-primary)}
.tone-primary .btn-solid{background:var(--on-primary);border-color:var(--on-primary);color:var(--primary)}
.tone-primary .btn-ghost{color:var(--on-primary);border-color:currentColor}
.tone-ink{background:var(--text);color:var(--bg)}
.tone-ink .muted,.tone-ink .lead,.tone-ink .eyebrow,.tone-ink a:not(.btn){color:var(--bg)}
.tone-ink .btn-ghost{color:var(--bg);border-color:color-mix(in srgb,var(--bg) 55%,transparent)}
.word-box{display:inline-block;padding:0 .3em;background:var(--accent);color:var(--on-accent);border:2px solid var(--text);border-radius:.3em;transform:rotate(-2.5deg)}
em.accent{font-family:var(--font-accent);font-style:italic;font-weight:500;letter-spacing:0;text-transform:none;color:var(--link)}
:lang(hi) em.accent{font-style:normal;font-weight:inherit}
.tone-primary em.accent,.cta-band em.accent,.cta-panel em.accent{color:var(--accent-on-primary)}
.muted,.lead{color:var(--muted)}
.lead{font-size:1.12rem}
.eyebrow{font-size:.8rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--link);margin:0 0 .8rem}
/* Spaced letters pull Devanagari words apart. The name of the business keeps its own spacing. */
:lang(hi):not(.brand,.brand *){letter-spacing:0!important}
.head{max-width:44rem;margin-bottom:clamp(2rem,4vw,3.25rem)}
.head-center{margin-inline:auto;text-align:center}
.head .lead{margin:0}
.grid{display:grid;gap:clamp(1.25rem,2.5vw,2rem)}
.card{background:var(--bg);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);padding:clamp(1.35rem,2.5vw,2rem);box-shadow:var(--shadow)}
.card h3{margin:0;font-size:1.3rem}
.card p{margin:0}
.included{list-style:none;margin:0;padding:0;font-size:.95rem}
.included li{position:relative;padding:.15rem 0 .15rem 1.4rem}
.included li::before{content:"✓";position:absolute;left:0;color:var(--link);font-weight:700}
.actions{display:flex;flex-wrap:wrap;gap:.8rem;margin-top:2rem}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:3rem;padding:.7rem 1.5rem;border:2px solid transparent;border-radius:var(--radius-button);font:inherit;font-weight:700;text-decoration:none;cursor:pointer;transition:transform .15s ease,filter .15s ease}
.btn:hover{transform:translateY(-1px);filter:brightness(1.07)}
.btn-solid{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.btn-ghost{color:var(--text);border-color:var(--border);background:transparent}
:focus-visible{outline:3px solid var(--link);outline-offset:3px}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.skip{position:absolute;left:-999rem}
.skip:focus{left:1rem;top:1rem;z-index:50;background:var(--bg);padding:.6rem 1rem}
.ph{display:inline-block;background:#fff3b0;color:#4a3b00;border:1px dashed #8a6d00;border-radius:4px;padding:0 .4rem;font-size:.9em}
.art{position:relative;overflow:hidden;width:100%;min-height:14rem;background:linear-gradient(150deg,var(--surface),color-mix(in srgb,var(--primary) 22%,var(--surface)));container-type:inline-size}
.art span{position:absolute;display:block}
.art-ring{width:62%;aspect-ratio:1;border-radius:50%;border:clamp(1rem,5cqw,3rem) solid var(--primary);right:-14%;top:-12%;opacity:.9}
.art-block{width:46%;height:52%;left:-6%;bottom:-8%;background:var(--accent);border-radius:calc(var(--radius) * 3);transform:rotate(14deg);opacity:.85}
.art-initial{left:50%;top:50%;transform:translate(-50%,-50%);font-family:var(--font-heading);font-weight:var(--heading-weight);font-size:34cqw;line-height:1;color:var(--text);opacity:.14}
.backdrop-dots .hero:not(.hero-cover){background-image:radial-gradient(var(--border) 1.2px,transparent 1.2px);background-size:22px 22px}
.backdrop-grid .hero:not(.hero-cover){background-image:linear-gradient(var(--border) 1px,transparent 1px),linear-gradient(90deg,var(--border) 1px,transparent 1px);background-size:56px 56px}
.backdrop-glow .hero:not(.hero-cover){background-image:radial-gradient(60rem 30rem at 85% 0%,color-mix(in srgb,var(--primary) 20%,transparent),transparent 70%)}
.site-header{border-bottom:1px solid var(--border);background:var(--bg);position:relative;z-index:20}
.header-row{display:flex;align-items:center;justify-content:space-between;gap:1.25rem;min-height:5rem}
.brand{font-family:var(--font-heading);font-weight:var(--heading-weight);font-size:1.35rem;color:var(--text);text-decoration:none;line-height:1.25}
.brand img{max-height:3.25rem;width:auto}
.site-header ul,.site-footer ul{list-style:none;margin:0;padding:0}
.nav-wide{display:none}
.nav-wide ul{display:flex;flex-wrap:wrap;gap:1.6rem}
.nav-wide a{color:var(--text);text-decoration:none;font-weight:600;padding-block:.5rem;border-bottom:2px solid transparent}
.nav-wide a[aria-current],.nav-wide a:hover{border-bottom-color:var(--primary)}
.header-tools{display:flex;align-items:center;gap:1rem}
.header-tools>.btn,.header-tools>.langs{display:none}
.langs{display:flex;gap:.75rem;font-size:.95rem}
.langs a{color:var(--muted)}
.langs a[aria-current]{color:var(--text);font-weight:700;text-decoration:none}
.nav-mobile summary{list-style:none;cursor:pointer;font-weight:700;border:1px solid var(--border);border-radius:var(--radius-button);padding:.55rem 1rem}
.nav-mobile summary::-webkit-details-marker{display:none}
.nav-mobile nav{position:absolute;left:0;right:0;top:100%;background:var(--bg);border-bottom:1px solid var(--border);box-shadow:var(--shadow);padding:1rem 1.25rem 1.5rem;display:grid;gap:1.25rem}
.nav-mobile li a{display:block;padding:.65rem 0;color:var(--text);font-weight:600;text-decoration:none;border-bottom:1px solid var(--border)}
.topbar{background:var(--primary);color:var(--on-primary);font-size:.9rem}
.topbar .wrap{display:flex;justify-content:space-between;flex-wrap:wrap;gap:.25rem 1.5rem;padding-block:.45rem}
.topbar a{color:inherit}
@media(min-width:960px){
.nav-wide{display:block}
.nav-mobile{display:none}
.header-tools>.btn{display:inline-flex}
.header-tools>.langs{display:flex}
.header-centered .header-row{display:grid;grid-template-columns:1fr auto 1fr;padding-block:1.25rem;row-gap:1rem}
.header-centered .brand{grid-column:2;grid-row:1;font-size:1.8rem;text-align:center}
.header-centered .header-tools{grid-column:3;grid-row:1;justify-content:flex-end}
.header-centered .nav-wide{grid-column:1/-1;grid-row:2}
.header-centered .nav-wide ul{justify-content:center}
.header-tools>.btn{white-space:nowrap}
.nav-wide ul{gap:.25rem 1.1rem;justify-content:center}
.nav-wide a{font-size:.94rem}
}
@media(min-width:960px) and (max-width:1279px){.site-header:not(.header-centered,.header-pill) .header-row{flex-wrap:wrap;row-gap:0;padding-block:.9rem}.site-header:not(.header-centered,.header-pill) .nav-wide{order:3;width:100%}.site-header:not(.header-centered,.header-pill) .nav-wide ul{justify-content:flex-start}}
/* A long menu has no room beside the name (see Header): it stands on its own line, or behind the menu button in the pill. */
@media(min-width:1280px){.header-long:not(.header-centered,.header-pill) .header-row{flex-wrap:wrap;row-gap:0;padding-block:.9rem}.header-long:not(.header-centered,.header-pill) .nav-wide{order:3;width:100%}.header-long:not(.header-centered,.header-pill) .nav-wide ul{justify-content:flex-start}}
@media(min-width:960px) and (max-width:1279px){.header-pill.header-long .nav-wide{display:none}.header-pill.header-long .nav-mobile{display:block}}
.site-footer{background:var(--surface);border-top:1px solid var(--border);padding-block:3.5rem 2rem;font-size:.98rem}
.site-footer h2{font-size:.85rem;letter-spacing:.14em;text-transform:uppercase;font-family:var(--font-body)}
.site-footer nav a{color:var(--text);text-decoration:none;display:inline-block;padding-block:.2rem}
.site-footer .social{display:flex;flex-wrap:wrap;gap:1rem}
.site-footer .legal{margin:2.5rem 0 0;padding-top:1.5rem;border-top:1px solid var(--border);font-size:.88rem;color:var(--muted)}
.site-footer .legal span,.legal a{display:inline-block;margin-inline-end:.6rem}
.footer-columns .cols{display:grid;gap:2rem}
.footer-centered{text-align:center}
.footer-centered nav ul,.footer-centered .social{display:flex;flex-wrap:wrap;justify-content:center;gap:1.5rem;margin-top:1.25rem}
.footer-compact{padding-block:2rem}
.footer-compact .wrap{display:flex;flex-wrap:wrap;justify-content:space-between;gap:1rem}
.footer-compact .legal{margin:0;padding:0;border:0}
@media(min-width:800px){.footer-columns .cols{grid-template-columns:1.4fr 1fr 1.2fr}.footer-columns .cols:has(>:nth-child(5)){grid-template-columns:1.3fr 1fr 1.2fr 1fr 1.2fr;gap:1.5rem}}
.to-server{display:inline;margin:0}
.to-server button{display:inline;min-height:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-decoration:underline;text-underline-offset:.18em;cursor:pointer}
.wa-float{position:fixed;right:1rem;bottom:1rem;z-index:30;background:#0b6e4f;color:#fff;font-weight:700;text-decoration:none;border-radius:999px;padding:.85rem 1.35rem;box-shadow:0 10px 30px -8px rgb(0 0 0 / .45)}
.quick-call,.quick-map{display:none}
body:has(.wa-float) .site-footer,body:has(.quick) .site-footer{padding-bottom:6rem}
@media(max-width:699px){
.quick{position:fixed;inset:auto 0 0 0;z-index:30;display:flex;gap:.5rem;padding:.5rem .75rem calc(.5rem + env(safe-area-inset-bottom));background:var(--bg);border-top:1px solid color-mix(in srgb,var(--text) 18%,transparent)}
.quick a{position:static;flex:1;display:flex;align-items:center;justify-content:center;min-height:2.9rem;border-radius:.6rem;font-weight:700;text-decoration:none;text-align:center;box-shadow:none;padding:.5rem}
.quick-call,.quick-map{background:var(--primary);color:var(--on-primary)}
.quick-map{background:transparent;color:var(--text);border:2px solid currentColor}
.quick-call,.quick-map{display:flex}
/* A link reached by keyboard scrolls clear of the bar instead of hiding behind it. */
html:has(.quick){scroll-padding-bottom:5.5rem}
}
.header-solid{background:var(--primary);border:0}
.header-solid::after{content:"";position:absolute;left:0;right:0;top:100%;height:10px;pointer-events:none;background:radial-gradient(circle at 12px 0,var(--primary) 9.5px,transparent 10.5px) repeat-x;background-size:24px 10px}
.header-solid .brand,.header-solid .nav-wide a,.header-solid .header-tools>.langs a,.header-solid .nav-mobile summary{color:var(--on-primary)}
.header-solid .brand{font-size:1.75rem}
.header-solid .nav-wide a[aria-current],.header-solid .nav-wide a:hover{border-bottom-color:currentColor}
.header-solid .header-tools>.btn-solid{background:var(--on-primary);border-color:var(--on-primary);color:var(--primary)}
.header-solid .nav-mobile summary{border-color:currentColor}
.site-footer.footer-solid{background:var(--text);color:var(--bg);border:0}
.footer-solid a,.footer-solid .brand,.footer-solid nav a,.footer-solid .legal{color:var(--bg)}
.footer-solid .legal{border-top-color:color-mix(in srgb,var(--bg) 35%,transparent)}
.header-blend{background:var(--primary);border:0}
.header-blend .brand,.header-blend .nav-wide a,.header-blend .header-tools>.langs a,.header-blend .nav-mobile summary{color:var(--on-primary)}
.header-blend .nav-wide a[aria-current],.header-blend .nav-wide a:hover{border-bottom-color:var(--accent-on-primary)}
.header-blend .header-tools>.btn-solid{background:var(--on-primary);border-color:var(--on-primary);color:var(--primary)}
.header-blend .nav-mobile summary{border-color:currentColor}
.header-pill{border:0;padding-top:.85rem}
.header-pill .header-row{min-height:4.25rem;background:var(--surface);border:1px solid var(--border);border-radius:999px;padding:.4rem .75rem .4rem 1.5rem;box-shadow:var(--shadow)}
.header-pill .brand{font-size:1.2rem}
.header-pill .nav-wide a[aria-current],.header-pill .nav-wide a:hover{border-bottom-color:var(--primary)}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition:none!important}}
`;
