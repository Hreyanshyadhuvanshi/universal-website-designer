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
${r} :lang(hi) .nav-wide a{letter-spacing:0}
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
