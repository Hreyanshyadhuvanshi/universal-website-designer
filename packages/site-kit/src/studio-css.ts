/**
 * The premium finish of a studio website (theme.backdrop "studio"): large editorial headings,
 * framed screenshots that scroll on hover, an uneven service grid and dark showcase bands.
 * CSS only; every movement stops for visitors who ask for less motion.
 */
const s = ".backdrop-studio";
export const studioCss = `
${s}{font-size:1.0625rem}
${s} h1,${s} h2,${s} h3{letter-spacing:-.025em}
${s}:lang(hi) h1,${s}:lang(hi) h2,${s}:lang(hi) h3{letter-spacing:0}
${s} h2{font-size:clamp(2.2rem,5vw,3.75rem);line-height:1.05}
${s} :lang(hi) h2{line-height:1.35}
${s} em.accent{font-weight:500;letter-spacing:-.01em}
${s} .tone-ink em.accent,${s} .pagehead em.accent{color:var(--accent)}
${s} .pagehead em.accent{color:var(--link)}
${s} .wrap{width:min(100% - 2.5rem,80rem)}
${s} .head{max-width:52rem}
${s} .eyebrow{display:inline-flex;align-items:center;gap:.6rem}
${s} .eyebrow::before{content:"";width:2rem;height:2px;background:var(--accent)}
${s} .btn{min-height:3.25rem;padding-inline:1.75rem;transition:transform .25s ease,box-shadow .25s ease,background-color .25s ease}
${s} .btn-solid:hover{box-shadow:0 14px 30px -12px var(--primary)}

${s} .site-header{position:sticky;top:0;background:color-mix(in srgb,var(--text) 96%,transparent);border:0;padding-block:.6rem;backdrop-filter:blur(12px)}
${s} .site-header .header-row{min-height:4rem;background:none;border:0;box-shadow:none;padding-block:0}
${s} .site-header .brand,${s} .site-header .nav-wide a,${s} .site-header .langs a,${s} .site-header summary{color:var(--bg)}
${s} .site-header .brand{font-size:1.45rem}
${s} .site-header .nav-wide a{font-weight:500;opacity:.82}
${s} .site-header .nav-wide a:hover,${s} .site-header .nav-wide a[aria-current]{opacity:1;border-bottom-color:var(--accent)}
${s} .site-header summary{border-color:rgb(255 255 255 / .28)}
${s} .nav-mobile nav{background:var(--text)}
${s} .nav-mobile li a{color:var(--bg);border-color:rgb(255 255 255 / .12)}
@media(min-width:960px){${s} .site-header .nav-wide a{font-size:.9rem}}

${s} .hero-collage{isolation:isolate;padding-block:clamp(3.5rem,8vw,7.5rem) 0;background:radial-gradient(55rem 32rem at 88% 8%,color-mix(in srgb,var(--primary) 38%,transparent),transparent 70%),radial-gradient(38rem 24rem at 0% 90%,color-mix(in srgb,var(--primary) 16%,transparent),transparent 70%),var(--text)}
${s} .hero-collage::before{content:"";position:absolute;inset:0;z-index:-1;background-image:linear-gradient(rgb(255 255 255 / .055) 1px,transparent 1px),linear-gradient(90deg,rgb(255 255 255 / .055) 1px,transparent 1px);background-size:64px 64px;mask-image:linear-gradient(#000,transparent 85%)}
${s} .hero-collage h1{font-size:clamp(2.6rem,5.2vw,4.75rem);line-height:1.04;margin-bottom:1.5rem}
${s} .hero-collage h1:lang(hi),${s} .hero-collage :lang(hi) h1{line-height:1.3}
@media(min-width:960px){${s} .hero-collage .wrap{grid-template-columns:1.15fr .85fr;gap:3rem}}
${s} .hero-collage .lead{max-width:32rem;font-size:1.2rem}
${s} .hero-collage .actions{margin-top:2.25rem}
${s} .hero-collage .shots{position:relative;display:block;min-height:clamp(19rem,44vw,38rem)}
${s} .hero-collage .shots>.frame{position:absolute;margin:0;box-shadow:0 50px 90px -40px rgb(0 0 0 / .85)}
${s} .hero-collage .shots>.frame:nth-child(1){width:84%;right:0;top:0}
${s} .hero-collage .shots>.frame:nth-child(2){width:55%;left:0;top:42%;z-index:2}
${s} .hero-collage .shots>.frame:nth-child(3){width:46%;right:-2%;top:58%;z-index:1}
${s} .hero-collage .frame img{aspect-ratio:3/2;border:0;border-radius:0;box-shadow:none;animation:none}
@media(prefers-reduced-motion:no-preference){
${s} .hero-collage .shots>.frame{animation:studio-rise .9s cubic-bezier(.2,.7,.2,1) both,studio-float 9s ease-in-out 1s infinite alternate}
${s} .hero-collage .shots>.frame:nth-child(2){animation-delay:.15s,2.5s}
${s} .hero-collage .shots>.frame:nth-child(3){animation-delay:.3s,4s}
}
@keyframes studio-rise{from{opacity:0;translate:0 2.5rem}}
@keyframes studio-float{to{transform:translateY(-12px)}}

${s} .ticker{grid-column:1/-1;width:100vw;margin-left:calc(50% - 50vw);margin-top:clamp(2rem,5vw,4rem);overflow:hidden;border-top:1px solid rgb(255 255 255 / .14);padding-block:1.25rem;display:flex}
${s} .ticker ul{display:flex;flex:none;gap:3rem;margin:0;padding:0 1.5rem;list-style:none;white-space:nowrap;font-family:var(--font-heading);font-size:clamp(1.1rem,2.2vw,1.6rem);opacity:.75}
${s} .ticker li::after{content:"✦";margin-left:3rem;color:var(--accent)}
@media(prefers-reduced-motion:no-preference){${s} .ticker ul{animation:studio-run 45s linear infinite}}
@keyframes studio-run{to{transform:translateX(-100%)}}
${s} .motion{grid-column:1/-1;justify-self:end;display:flex;gap:.5rem;align-items:center;min-height:2.75rem;font-size:.9rem;cursor:pointer}
${s} .hero-collage:has(.motion input:checked) :is(.shots>.frame,.ticker ul){animation-play-state:paused}
@media(prefers-reduced-motion:reduce){${s} .motion{display:none}${s} .ticker ul{flex:1;flex-wrap:wrap;white-space:normal;gap:.5rem 1.25rem;font-size:1rem}${s} .ticker li::after{margin-left:1.25rem}${s} .ticker ul[aria-hidden]{display:none}}

${s} .frame{position:relative;display:block;overflow:hidden;border-radius:14px;background:#26231f;padding-top:1.9rem;border:1px solid rgb(127 120 110 / .35)}
${s} .frame::before{content:"";position:absolute;top:.7rem;left:.9rem;width:.55rem;height:.55rem;border-radius:50%;background:#ff5f57;box-shadow:.95rem 0 #febc2e,1.9rem 0 #28c840}
${s} .frame img{display:block;width:100%;object-fit:cover;object-position:top}

${s} .works-showcase .listings{gap:clamp(1.25rem,3vw,2.5rem);grid-template-columns:repeat(auto-fill,minmax(min(100%,27rem),1fr))}
${s} .works-showcase .card{padding:.9rem .9rem 1.5rem;border-radius:22px;transition:transform .35s ease,box-shadow .35s ease,border-color .35s ease}
${s} .works-showcase .card:hover{transform:translateY(-6px);border-color:var(--accent);box-shadow:0 30px 60px -35px rgb(0 0 0 / .55)}
${s} .works.works-showcase .frame img{aspect-ratio:4/3;margin:0;border:0;border-radius:0;transition:object-position .8s ease}
${s} .works.works-showcase .card:hover .frame img{object-position:bottom;transition:object-position 5s linear}
${s} .works-showcase .card>:not(.frame){margin-inline:.6rem}
${s} .works-showcase .card h2,${s} .works-showcase .card h3{font-size:1.65rem;line-height:1.2;margin:0}
${s} .works-showcase .card .eyebrow{margin-top:.75rem;margin-bottom:0}
${s} .works-showcase .tile{aspect-ratio:4/3}
${s} .tone-ink .card{background:color-mix(in srgb,var(--bg) 7%,var(--text));border-color:rgb(255 255 255 / .12);color:var(--bg)}
${s} .tone-ink .card .muted{color:color-mix(in srgb,var(--bg) 72%,var(--text))}
${s} .tone-ink .card .eyebrow,${s} .tone-ink .card .soon{color:var(--accent)}
${s} .tone-ink .card .btn-ghost{color:var(--bg);border-color:rgb(255 255 255 / .35)}

${s} .services-cards .card{position:relative;min-height:19rem;padding:2rem;border-radius:22px;transition:background-color .3s,color .3s,transform .3s}
${s} .services-cards .card h3{font-size:1.5rem;line-height:1.15}
${s} .services-cards .num{font-size:3rem;letter-spacing:-.04em;line-height:1;margin-bottom:.75rem}
${s} .services-cards .card:hover{background:var(--text);color:var(--bg);transform:translateY(-4px)}
${s} .services-cards .card:hover .muted{color:color-mix(in srgb,var(--bg) 75%,var(--text))}
${s} .services-cards .card:hover .num,${s} .services-cards .card:hover a,${s} .services-cards .card:hover li::before{color:var(--accent)}
@media(min-width:1000px){
${s} .services-cards .grid{grid-template-columns:repeat(4,1fr)}
${s} .services-cards .card:nth-child(1){grid-column:span 2}
${s} .services-cards .card:nth-child(8){grid-column:1/-1;min-height:0}
${s} .services-cards .card:is(:nth-child(1),:nth-child(8)){background:var(--primary);color:var(--on-primary)}
${s} .services-cards .card:is(:nth-child(1),:nth-child(8)) *,${s} .services-cards .card:is(:nth-child(1),:nth-child(8)) li::before{color:var(--on-primary)}
${s} .services-cards .card:is(:nth-child(1),:nth-child(8)):hover *,${s} .services-cards .card:is(:nth-child(1),:nth-child(8)):hover li::before{color:var(--bg)}
${s} .services-cards .card:nth-child(8) .included{display:flex;flex-wrap:wrap;column-gap:2rem}
${s} .services-cards .card:is(:nth-child(1),:nth-child(8)) h3{font-size:2.2rem}
}

${s} .highlights-grid .grid{gap:0;border-top:1px solid var(--border);grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))}
${s} .highlights-grid .grid>*{border:0;border-bottom:1px solid var(--border);padding:2rem 2rem 2rem 0}
${s} .highlights-grid h3{font-size:1.4rem}

${s} .steps-cards .head{text-align:left;margin-inline:0}
${s} .steps-cards li{border-radius:22px;padding:2rem}
${s} .steps-cards li::before{display:block;width:auto;height:auto;background:none;font-size:4rem;line-height:1;color:var(--accent);margin-bottom:1.25rem}
@media(min-width:1000px){${s} .steps-cards ol{grid-template-columns:repeat(3,1fr)}}

${s} .cta-band{position:relative;padding-block:clamp(5rem,11vw,9rem);text-align:center}
${s} .cta-band.tone-ink{background:radial-gradient(45rem 22rem at 50% 110%,color-mix(in srgb,var(--primary) 55%,transparent),transparent 70%),var(--text)}
${s} .cta-band h2{font-size:clamp(2.5rem,6.5vw,5.25rem);max-width:18ch;margin-inline:auto}
${s} .cta-band .actions{justify-content:center}

${s} .pagehead{padding-block:clamp(4rem,9vw,7rem) clamp(2rem,5vw,3.5rem);background:radial-gradient(40rem 18rem at 50% 0,color-mix(in srgb,var(--primary) 16%,transparent),transparent 70%),var(--bg)}
${s} .pagehead h1{font-size:clamp(2.8rem,7vw,5.5rem);line-height:1.05}

${s} .site-footer{padding-top:5rem}
${s} .site-footer .brand{font-size:2rem}
${s} .site-footer h2{font-size:.82rem;letter-spacing:.14em;line-height:1.4;margin-bottom:1rem;color:var(--accent)}

@supports (animation-timeline:view()){
@media(prefers-reduced-motion:no-preference){
${s} :is(.services-cards .card,.works-showcase .entry,.steps-cards li){animation:studio-up linear both;animation-timeline:view();animation-range:entry 0% entry 55%}
}
}
@keyframes studio-up{from{translate:0 3rem}}
`;
