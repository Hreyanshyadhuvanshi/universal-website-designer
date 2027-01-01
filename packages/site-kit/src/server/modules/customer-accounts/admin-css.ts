/** Plain, readable admin styles. Kept apart from the website's design on purpose. */
export const adminCss = `
*,*::before,*::after{box-sizing:border-box}
:lang(hi){letter-spacing:0!important}
body{margin:0;font:16px/1.55 system-ui,"Nirmala UI",sans-serif;background:#f4f5f7;color:#16181d}
a{color:#14479c}
.skip{position:absolute;left:-999rem}.skip:focus{left:1rem;top:1rem;background:#fff;padding:.5rem}
:focus-visible{outline:3px solid #1d63d8;outline-offset:2px}
.top{display:flex;flex-wrap:wrap;gap:.75rem 1.5rem;align-items:center;padding:.8rem 1.25rem;background:#fff;border-bottom:1px solid #d8dbe2}
.top ul{display:flex;flex-wrap:wrap;gap:1rem;list-style:none;margin:0;padding:0}
.top a[aria-current]{font-weight:700}
.lang{margin-left:auto;display:flex;gap:.25rem;align-items:center}.lang+.who{margin-left:0}
.who{margin-left:auto;display:flex;gap:.75rem;align-items:center;font-size:.9rem;color:#4a505c}
main{width:min(100% - 2rem,60rem);margin:1.5rem auto 4rem}
h1{font-size:1.6rem;line-height:1.25;margin:0 0 1rem}
h2{font-size:1.15rem;margin:1.75rem 0 .75rem}
.panel,fieldset{background:#fff;border:1px solid #d8dbe2;border-radius:8px;padding:1.1rem;margin:0 0 1rem}
.narrow{max-width:26rem}
form.panel,fieldset{display:grid;gap:.8rem}
fieldset{min-width:0}
legend{font-weight:700;padding:0 .35rem}
label{display:grid;gap:.3rem;font-weight:600;font-size:.95rem}
label.check{display:flex;gap:.5rem;align-items:center;font-weight:400}
input,textarea,select{font:inherit;width:100%;padding:.55rem .7rem;border:1px solid #6d7482;border-radius:6px;background:#fff;color:inherit}
input[type=checkbox]{width:auto}
textarea{resize:vertical}
.pair{display:grid;gap:.8rem}
@media(min-width:44rem){.pair{grid-template-columns:1fr 1fr}}
button{font:inherit;font-weight:700;justify-self:start;padding:.6rem 1.2rem;border:1px solid #14479c;border-radius:6px;background:#14479c;color:#fff;cursor:pointer}
button.quiet{background:#fff;color:#14479c}
button.danger{background:#a11d27;border-color:#a11d27}
.actions{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center}
.notice{padding:.75rem 1rem;border-radius:6px;border:1px solid}
.notice-ok{background:#e7f6ea;border-color:#2c7a3f;color:#14421f}
.notice-error{background:#fdeaea;border-color:#a11d27;color:#6d1119}
.notice-warn{background:#fff4d6;border-color:#8a6400;color:#4d3800}
.scroll{overflow-x:auto;background:#fff;border:1px solid #d8dbe2;border-radius:8px}
table{border-collapse:collapse;width:100%}
th,td{text-align:left;padding:.6rem .8rem;border-bottom:1px solid #e4e6eb;vertical-align:top}
tr.new td{font-weight:700}
.badge{display:inline-block;font-size:.8rem;font-weight:700;padding:.05rem .55rem;border-radius:99px;background:#e6e8ee;color:#2d323c}
.badge-new{background:#dbe8ff;color:#0f3678}
.badge-active,.badge-confirmed,.badge-admitted,.badge-completed,.badge-done{background:#d9f0df;color:#14421f}
.badge-scheduled,.badge-working,.badge-replied{background:#e8e2fb;color:#35206d}
.badge-waiting,.badge-held,.badge-pending,.badge-expiring{background:#fff0cc;color:#4d3800}
.badge-booked{background:#d9f0df;color:#14421f}
.badge-declined,.badge-cancelled,.badge-missed,.badge-expired{background:#fbe0e2;color:#6d1119}
.tiles{display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr));list-style:none;margin:0;padding:0}
.tiles a{display:block;background:#fff;border:1px solid #d8dbe2;border-radius:8px;padding:1.25rem;font-weight:700;text-decoration:none}
dl{display:grid;gap:.9rem;margin:0}
dt{font-size:.8rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#4a505c}
dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}
.hint{color:#4a505c;font-size:.92rem}
form+form.panel,form.actions+form.panel,form.actions+.tiles{margin-top:1.5rem}
.week{display:grid;gap:.5rem}
.week>div{display:grid;gap:.5rem;grid-template-columns:repeat(2,minmax(0,1fr));align-items:end}
.week label{min-width:0;grid-template-columns:minmax(0,1fr)}
.week input:not([type=checkbox]),.week select{min-width:0}
.week strong{grid-column:1/-1;overflow-wrap:anywhere}
.week .money{grid-column:1/-1;display:grid;gap:.5rem;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));align-items:end}
.message h3{margin:0;font-size:1.05rem;overflow-wrap:anywhere}
.words{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4f5f7;border-radius:.5rem;padding:.7rem .85rem;margin:.5rem 0}
button .words{background:none;padding:0;white-space:nowrap}
a.open{display:inline-block;font-weight:700}
.kind{display:grid;gap:.35rem;padding:.8rem 0;border-bottom:1px solid #dde0e6}
.kind:last-child{border-bottom:0}
.badge-message-sent{background:#dcf3e3;color:#14532d}
.badge-message-failed{background:#fde2e2;color:#7f1d1d}
.badge-message-waiting,.badge-message-sending{background:#fff1cc;color:#5c4400}
.badge-message-skipped{background:#e8eaee;color:#333a45}
.badge-payment-paid{background:#dcf3e3;color:#14532d}
.badge-payment-attention{background:#fde2e2;color:#7f1d1d}
.badge-payment-created{background:#fff1cc;color:#5c4400}
.badge-payment-lapsed,.badge-payment-refunded{background:#e8eaee;color:#333a45}
.closures label:nth-of-type(n+3){grid-column:1/-1}
@media(min-width:44rem){.week>div{grid-template-columns:7rem repeat(4,minmax(0,1fr))}.week strong{grid-column:auto;padding-bottom:.6rem}.closures label:nth-of-type(n+3){grid-column:auto}}
.codes{display:grid;gap:.6rem 1rem;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr));align-items:end;padding:.8rem 0;border-bottom:1px solid #e4e6eb}
.codes>strong,.codes>.check{grid-column:1/-1}
.checks{display:flex;flex-wrap:wrap;gap:.4rem 1.25rem}
.days h2{display:flex;flex-wrap:wrap;gap:.25rem 1rem;align-items:baseline;justify-content:space-between}
.lines .line{display:grid;gap:.4rem;margin-bottom:.8rem}
@media(min-width:44rem){.lines .line{grid-template-columns:3fr 1fr 1.2fr 1fr}.lines .line input{min-width:0}}
.badge-invoice-issued{background:#dbe8ff;color:#0f3678}
.badge-invoice-paid{background:#d9f0df;color:#14421f}
.badge-invoice-overdue{background:#fbe0e2;color:#6d1119}
.badge-invoice-void{background:#e8eaee;color:#333a45}
.view{text-transform:capitalize}
.badge-quote-issued{background:#dbe8ff;color:#0f3678}
.badge-quote-accepted{background:#d9f0df;color:#14421f}
.badge-quote-expired,.badge-quote-declined{background:#e8eaee;color:#333a45}
.invoice{background:#fff;color:#111;border:1px solid #d8dbe2;border-radius:8px;padding:clamp(1rem,4vw,2.5rem);max-width:52rem}
.invoice .words{background:none;border-radius:0;padding:0;margin:0;white-space:normal}
.invoice header{display:flex;flex-wrap:wrap;gap:1.5rem;justify-content:space-between;margin-bottom:1.5rem}
.invoice h2{margin:0 0 .4rem;font-size:1.4rem}
.invoice h3{margin:1rem 0 .3rem;font-size:.85rem;text-transform:uppercase;letter-spacing:.06em}
.invoice p{margin:.15rem 0}
.invoice .meta{text-align:right}
.invoice .title{font-size:1.6rem;font-weight:700}
.invoice .stamp{font-weight:700;text-transform:uppercase;border:2px solid currentColor;display:inline-block;padding:.1rem .6rem;margin-top:.4rem}
.invoice .keep{white-space:pre-wrap}
.invoice .foot{margin-top:1.5rem;font-size:.9rem}
.invoice .tablewrap{overflow-x:auto}
.invoice table{min-width:30rem}
.invoice .num{text-align:right;white-space:nowrap}
.invoice .sum{display:grid;grid-template-columns:1fr auto;gap:.25rem 0;margin:1rem 0 1rem auto;max-width:22rem}
.invoice .sum dt{text-transform:none;letter-spacing:0;font-size:1rem;font-weight:400;color:#111}
.invoice .sum dd{padding-left:1.5rem}
.invoice .sum .row{display:contents}
.invoice .sum dd{text-align:right;margin:0;white-space:normal}
.invoice .sum .grand{font-size:1.15rem;font-weight:700;border-top:2px solid #111;padding-top:.4rem;color:#111;text-transform:none;letter-spacing:0}
@media print{.invoice .tablewrap{overflow:visible}.top,h1,.noprint,.skip{display:none!important}body{background:#fff}main{padding:0;max-width:none}.invoice{border:0;padding:0;max-width:none}}
@media(max-width:40rem){
.inbox thead{position:absolute;left:-999rem}
.inbox table,.inbox tbody,.inbox tr,.inbox td{display:block}
.inbox tr{padding:.6rem 0;border-bottom:1px solid #e4e6eb}
.inbox td{padding:.1rem .8rem;border:0;overflow-wrap:anywhere}
}
`;
