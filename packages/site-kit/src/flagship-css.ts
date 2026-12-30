/**
 * The own finish of two flagship designs, chosen by theme.backdrop: "care" (healthcare) and
 * "retreat" (hospitality). CSS only, and nothing here applies to any other design.
 */
const c = ".backdrop-care";
export const careCss = `
${c} h1,${c} h2,${c} h3{letter-spacing:-.015em}
${c}:lang(hi) h1,${c}:lang(hi) h2,${c}:lang(hi) h3{letter-spacing:0}
${c} main h2{font-size:clamp(2rem,4.2vw,3.1rem);line-height:1.12}
${c} main :lang(hi) h2{line-height:1.35}
/* A cross in a rounded square beside the name. */
${c} .brand{display:inline-flex;align-items:center;gap:.65rem}
${c} .site-header .brand::before{content:"";flex:none;width:2.1rem;height:2.1rem;border-radius:.7rem;background:linear-gradient(var(--on-primary),var(--on-primary)) center/.34rem 1.15rem no-repeat,linear-gradient(var(--on-primary),var(--on-primary)) center/1.15rem .34rem no-repeat,var(--primary)}
${c} .hero-statement{border-radius:0 0 clamp(1.5rem,5vw,4rem) clamp(1.5rem,5vw,4rem);padding-top:clamp(2rem,5vw,4.5rem)}
${c} .statement-media{padding:.6rem .6rem 0;border-radius:999px 999px 0 0;background:color-mix(in srgb,var(--on-primary) 12%,transparent);width:100%;max-width:30rem;margin-inline:auto}
${c} .statement-media>img,${c} .statement-media>.art{display:block;border-radius:999px 999px calc(var(--radius) * .6) calc(var(--radius) * .6)}
${c} .services-cards .card{border-top:5px solid var(--primary);padding-top:1.9rem}
${c} .services-cards .num{display:grid;place-items:center;width:2.9rem;height:2.9rem;border-radius:50%;background:var(--surface);letter-spacing:0;font-weight:700}
${c} .steps-cards li{border-radius:var(--radius);box-shadow:none}
${c} .steps-cards li::before{background:var(--primary);color:var(--on-primary)}
${c} .about-split img,${c} .about-split .art{border-radius:999px 999px var(--radius) var(--radius);aspect-ratio:4/4.4;max-width:28rem;margin-inline:auto}
${c} .highlights li,${c} .highlights .card{border-radius:var(--radius)}
${c} .cta-panel .box{border-radius:calc(var(--radius) * 2.6)}
`;

const r = ".backdrop-retreat";
export const retreatCss = `
${r} h1,${r} h2,${r} h3{font-weight:500;letter-spacing:-.01em}
${r}:lang(hi) h1,${r}:lang(hi) h2,${r}:lang(hi) h3{letter-spacing:0}
${r} main h2{font-size:clamp(2.2rem,5vw,3.9rem);line-height:1.1}
${r} main :lang(hi) h2{line-height:1.35}
${r} .eyebrow{letter-spacing:.24em}
${r} .site-header .brand{letter-spacing:.14em;text-transform:uppercase;font-size:clamp(1.15rem,2.4vw,1.7rem)}
${r} .nav-wide a{font-size:.8rem;letter-spacing:.2em;text-transform:uppercase}
${r} :lang(hi) .nav-wide a{letter-spacing:0;font-size:.95rem}
${r} .eyebrow:lang(hi){letter-spacing:0}
/* The opening fills the screen, with everything in the middle of the picture. */
${r} .hero-cover{min-height:min(52rem,88vh);align-items:center;text-align:center;padding-bottom:8rem}
${r} .hero-cover h1{font-size:clamp(2.9rem,8vw,6.5rem);line-height:1.04;max-width:14ch;margin-inline:auto}
${r} :lang(hi) .hero-cover h1{line-height:1.35}
${r} .hero-cover .lead{margin-inline:auto}
${r} .hero-cover .actions{justify-content:center}
${r} .hero-cover .hero-bg::after{background:linear-gradient(rgb(14 11 8 / .55),rgb(14 11 8 / .68))}
/* The enquiry panel rides up over the opening picture. Each section sits in its own wrapper. */
${r} div:has(>.hero-cover)+div>.cta-panel{position:relative;z-index:2;margin-top:-4.5rem;margin-bottom:clamp(3rem,6vw,5rem);padding-block:0}
${r} div:has(>.hero-cover)+div>.cta-panel .box{display:grid;gap:1rem 2.5rem;align-items:center;text-align:left;padding:clamp(1.5rem,3vw,2.25rem);border-top:3px solid var(--accent);box-shadow:0 30px 60px -35px rgb(0 0 0 / .55)}
${r} div:has(>.hero-cover)+div>.cta-panel h2{margin:0;font-size:clamp(1.6rem,2.6vw,2.2rem)}
${r} div:has(>.hero-cover)+div>.cta-panel .lead{margin:0}
${r} div:has(>.hero-cover)+div>.cta-panel .actions{margin:0;justify-content:flex-start}
${r} .services-rows .row{gap:0;margin-bottom:clamp(2.5rem,6vw,5rem)}
${r} .services-rows .row img,${r} .services-rows .row .tile{aspect-ratio:4/3;border-radius:0}
${r} .services-rows .tile{font-style:italic;background:linear-gradient(150deg,var(--surface),color-mix(in srgb,var(--accent) 28%,var(--surface)))}
${r} .services-rows .row>div:not(.tile){position:relative;background:var(--bg);border:1px solid var(--border);border-top:3px solid var(--accent);padding:clamp(1.4rem,3vw,2.5rem);margin:-2rem 1rem 0}
${r} .services-rows h3{font-size:clamp(1.6rem,2.8vw,2.3rem)}
${r} .gallery-mosaic img{border-radius:0}
${r} .about-statement{padding-block:clamp(4.5rem,10vw,8rem)}
@media(min-width:800px){
${r} div:has(>.hero-cover)+div>.cta-panel .box{grid-template-columns:auto 1fr auto}
${r} .services-rows .row{grid-template-columns:repeat(12,1fr);align-items:center}
${r} .services-rows .row>:first-child{grid-area:1/6/2/13}
${r} .services-rows .row>:last-child{grid-area:1/1/2/7;margin:0;z-index:1}
${r} .services-rows .row:nth-child(even)>:first-child{grid-area:1/1/2/8;order:0}
${r} .services-rows .row:nth-child(even)>:last-child{grid-area:1/7/2/13}
}
`;

/* "dining": the food list is a printed card laid on a dark table. */
const d = ".backdrop-dining";
export const diningCss = `
${d} main h2{font-size:clamp(2.1rem,4.6vw,3.5rem);line-height:1.12}
${d} main :lang(hi) h2{line-height:1.35}
${d} .eyebrow{letter-spacing:.22em}
${d} .eyebrow:lang(hi){letter-spacing:0}
${d} .site-header{border-bottom:3px double var(--primary)}
${d} .hero-overlap .hero-note{background:var(--bg);border:1px solid var(--primary);outline:1px solid var(--primary);outline-offset:-7px}
${d} .hero-overlap h1{font-size:clamp(2rem,3.4vw,3.1rem)}
@media(max-width:600px){${d} .hero-overlap .hero-note{margin-inline:0;padding:1.4rem 1.15rem}${d} .hero-overlap h1{font-size:1.95rem}}
${d} .menu .wrap{--text:#2a1c12;--muted:#5f4c3c;--border:#cdb894;--primary:#8d3b2a;--on-primary:#fff;--link:#8d3b2a;color:var(--text);background:#f6ecda;padding:clamp(1.75rem,5vw,4rem) clamp(1.1rem,4vw,3.5rem);border:1px solid #8d3b2a;outline:1px solid #8d3b2a;outline-offset:-9px;max-width:68rem}
${d} .menu h2,${d} .menu .head{text-align:center;margin-inline:auto}
${d} .menu h3{text-align:center;font-style:italic;font-size:1.9rem;border-bottom:1px solid var(--primary)}
${d} .menu .legend{justify-content:center}
${d} .menu .line>span:first-child{flex:1;display:flex;align-items:baseline;gap:.25rem}
${d} .menu .line>span:first-child::after{content:"";flex:1;min-width:1.5rem;border-bottom:2px dotted var(--border)}
${d} .menu .actions{justify-content:center}
${d} .gallery img{border:1px solid var(--border);padding:.4rem;background:var(--surface)}
`;

/* "boutique": a woven border in maroon and gold, and arched pieces. */
const b = ".backdrop-boutique";
const weave = "repeating-linear-gradient(90deg,var(--primary) 0 14px,var(--accent) 14px 18px,var(--primary) 18px 22px,var(--accent) 22px 26px)";
export const boutiqueCss = `
${b} main h2{font-size:clamp(2.1rem,4.6vw,3.5rem);line-height:1.12}
${b} main :lang(hi) h2{line-height:1.35}
${b} .eyebrow{letter-spacing:.2em}
${b} .eyebrow:lang(hi){letter-spacing:0}
${b} .site-header{border:0;padding-bottom:8px;background:${weave} bottom/100% 8px no-repeat,var(--bg)}
${b} .site-header .brand{font-style:italic;letter-spacing:.02em}
${b} .hero-framed{background:var(--surface)}
${b} .hero-framed .eyebrow{background:var(--bg);border-color:var(--accent)}
${b} .framed-media{background:var(--bg);border:2px solid var(--accent)}
${b} main .section:is(.catalogue,.products-arch,.gallery) h2::after{content:"";display:block;width:5rem;height:6px;margin-top:.9rem;background:${weave}}
/* A shop with a catalogue shows its wares in the same arches as a plain product list. */
${b} .catalogue .card{border-color:var(--accent)}
${b} .catalogue .card :is(img,.tile){aspect-ratio:3/4;border-radius:999px 999px var(--radius) var(--radius)}
${b} .products-arch .item{border:1px solid var(--accent)}
${b} .about-statement{background-image:${weave},${weave};background-position:top,bottom;background-size:100% 8px;background-repeat:no-repeat;padding-block:clamp(4rem,9vw,7rem)}
${b} .cta-panel .box{border:1px solid var(--accent);outline:1px solid var(--accent);outline-offset:-9px}
`;

/* "chambers": a letterhead. A dark opening, ruled lines and numbered practice areas. */
const h = ".backdrop-chambers";
export const chambersCss = `
${h} main h2{font-size:clamp(2rem,4.4vw,3.3rem);line-height:1.15}
${h} main :lang(hi) h2{line-height:1.35}
${h} .eyebrow{letter-spacing:.22em}
${h} .eyebrow:lang(hi){letter-spacing:0}
${h} .site-header{border-top:5px solid var(--accent)}
${h} .hero-editorial{background:var(--primary);color:var(--on-primary)}
${h} .hero-editorial .eyebrow,${h} .hero-editorial .lead{color:var(--on-primary)}
${h} .hero-editorial .hero-top{border-color:var(--accent);border-block-width:3px;border-block-style:double}
${h} .hero-editorial .btn-solid{background:var(--on-primary);border-color:var(--on-primary);color:var(--primary)}
${h} .hero-editorial .btn-ghost{color:var(--on-primary);border-color:currentColor}
${h} .hero-editorial .hero-media{border:1px solid var(--accent);padding:.6rem}
${h} main .section:not(.hero,.cta) h2::before{content:"";display:block;width:3.5rem;border-top:3px solid var(--accent);margin-bottom:1rem}
${h} :is(.team-portrait,.about-statement,.steps-cards) h2::before{margin-inline:auto}
${h} .services-index .num{font-family:var(--font-heading);font-size:1.3rem;letter-spacing:.02em}
${h} .cta-panel .box{border-top:5px solid var(--accent)}
`;

/* "barber": white pages, a black price board and the stripe of a barber's pole. */
const p = ".backdrop-barber";
const pole = "repeating-linear-gradient(135deg,var(--text) 0 14px,var(--accent) 14px 22px,var(--bg) 22px 36px,var(--accent) 36px 44px)";
export const barberCss = `
${p} h1,${p} h2{letter-spacing:-.035em}
${p} :lang(hi) h1,${p} :lang(hi) h2,${p}:lang(hi) h1,${p}:lang(hi) h2{letter-spacing:0}
${p} em.accent{font-weight:400;letter-spacing:-.01em}
${p} main h2{font-size:clamp(2.1rem,4.8vw,3.7rem);line-height:1.08}
${p} main :lang(hi) h2,${p}:lang(hi) main h2{line-height:1.35}
${p} .site-header{border:0;padding-bottom:8px;background:${pole} bottom/100% 8px no-repeat,var(--bg)}
${p} .site-header .brand{font-weight:800;letter-spacing:-.02em}
${p} .hero-statement{background:var(--bg);color:var(--text)}
${p} .hero-statement :is(.eyebrow,.lead,em.accent){color:var(--text)}
${p} .hero-statement h1{font-size:clamp(2.9rem,7.4vw,6.2rem);line-height:.98}
${p} .hero-statement h1:lang(hi),${p} :lang(hi) .hero-statement h1,${p}:lang(hi) .hero-statement h1{font-size:clamp(2.4rem,6vw,4.8rem);line-height:1.3}
${p} .hero-statement .btn-solid{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
${p} .hero-statement .btn-ghost{color:var(--text)}
${p} .index-strip{border-top:2px solid var(--text)}
${p} .index-strip :is(a,span){color:var(--text)}
${p} .ratelist.tone-ink{border-top:8px solid var(--accent)}
${p} .ratelist.tone-ink .name a{color:var(--bg)}
${p} .tone-ink em.accent{color:var(--accent)}
${p} .tone-ink .btn-solid{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
${p} .ratelist.tone-ink :is(.price,.time){color:var(--accent)}
${p} .ratelist.tone-ink li{border-color:color-mix(in srgb,var(--bg) 24%,transparent)}
${p} .ratelist .name{font-size:1.2rem}
${p} .steps-cards li{border-radius:0;border:0;border-top:3px solid var(--text);box-shadow:none;background:transparent;padding-inline:0}
${p} main .steps-story :is(h1,h2){font-size:clamp(2.6rem,6.6vw,5.6rem);line-height:1}
${p} main :lang(hi) .steps-story :is(h1,h2),${p}:lang(hi) main .steps-story :is(h1,h2){font-size:clamp(2.2rem,5.4vw,4.4rem);line-height:1.3}
${p} .cta-panel .box{background:${pole} top/100% 10px no-repeat,var(--primary);border-radius:0}
@media(min-width:900px){${p} .ratelist-table.tone-ink .groups{max-width:none;grid-template-columns:1fr 1fr;gap:2.5rem 4rem}}
`;
