// The server's own pages: the setup steps' frame, the invite page (/join), the sign-in-with-a-code page and plain
// messages. Server-rendered HTML: no build step, no script or font from elsewhere, one small inline script with a
// per-response nonce. Phones first; light and dark. The invite page, the code pages and the messages are in the
// project's light look (`look: 'site'`): sand and paper, navy ink, mint buttons, round corners.
import { esc, nameHtml, REFERRER_POLICY } from './web.ts';
import { nameIn } from './one-line.ts';
import { brandLine, clubWord, homeName, isSportWorld, HOME_ICON, PRODUCT, speaksAsClub, TAB_ICON } from './brand.ts';
import { qrSvg } from './qr.ts';
import { DEFAULT_CASTS } from './github-app.ts';

const CSS = `
:root{--bg:#f4f6f9;--card:#fff;--fg:#1b2330;--muted:#5d6a79;--line:#dfe4ea;--accent:#2f6fed;--accent-fg:#fff;--ok:#18794e;--bad:#c4320a;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#11151b;--card:#1a2028;--fg:#e9edf2;--muted:#9ba6b3;--line:#2b333d;--accent:#5b8cff;--ok:#4cc38a;--bad:#ff7a5c}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:600px;margin:0 auto;padding:22px 16px 48px}
a{color:var(--accent)}
.brand{font-weight:700;letter-spacing:.06em;color:var(--muted);font-size:13px;text-transform:uppercase;margin:0}
.steps{display:flex;gap:6px;list-style:none;padding:0;margin:10px 0 22px;flex-wrap:wrap}
.steps li{font-size:13px;padding:4px 10px;border-radius:999px;background:var(--card);border:1px solid var(--line);color:var(--muted)}
.steps li.now{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.steps li.done{color:var(--ok)}
.steps li a{color:inherit;text-decoration:none}
h1{font-size:26px;line-height:1.25;margin:0 0 8px}
h2{font-size:18px;margin:0 0 8px}
.lead{color:var(--muted);margin:0 0 18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;margin:0 0 16px}
label{display:block;font-weight:600;margin:0 0 14px}
.hint{display:block;font-weight:400;color:var(--muted);font-size:14px}
input[type=text],input[type=time],select{display:block;width:100%;margin-top:6px;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg)}
input[type=time]{width:auto;display:inline-block}
fieldset{border:0;padding:0;margin:0 0 14px;min-width:0}
legend{font-weight:600;margin-bottom:6px;padding:0}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.chips label{display:inline-flex;align-items:center;gap:6px;font-weight:500;margin:0;padding:6px 12px;border:1px solid var(--line);border-radius:999px;background:var(--bg)}
.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.row label{margin:0}
button,.button{display:inline-block;font:inherit;font-weight:600;padding:12px 18px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--fg);cursor:pointer;text-decoration:none;text-align:center}
.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg);width:100%}
.big{font-size:18px;padding:16px 20px}
.wide{width:100%}
button.link{background:none;border:0;padding:0;color:var(--accent);font-weight:500;text-decoration:underline;width:auto}
.muted{color:var(--muted);font-size:14px}
.note{border-left:4px solid var(--accent);padding:10px 14px;background:var(--card);border-radius:8px;margin:0 0 16px;font-size:15px}
.bad{border-left-color:var(--bad)}
.people{list-style:none;margin:0 0 16px;padding:0}
.people li{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}
.people li:last-child{border-bottom:0}
.people img,.people .ph{width:36px;height:36px;border-radius:50%;background:var(--line);flex:none}
.people .who{flex:1 1 150px;min-width:0}
.people .who b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.people select{width:auto;display:inline-block;margin:0;padding:6px 8px;font-size:15px}
.people input[type=checkbox]{width:20px;height:20px;flex:none}
.dot{display:inline-block;width:12px;height:12px;border-radius:50%;vertical-align:middle;margin-right:6px}
${DEFAULT_CASTS.map((c) => `.c-${c.id.split(':')[1]}{background:${c.colour}}`).join('')}
.copy{display:flex;gap:8px;align-items:stretch}
.copy input{margin:0;flex:1;min-width:0}
.copy button{flex:none}
.qr{margin:22px auto 0;text-align:center}
.qr svg{width:200px;height:200px;border-radius:10px}
.qr figcaption{color:var(--muted);font-size:14px;margin-top:6px}
.center{text-align:center}
.join h1{font-size:34px;margin-bottom:6px}
.eyebrow{color:var(--muted);margin:24px 0 4px}
.code{font:600 28px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;text-align:center;text-transform:uppercase}
.nb{white-space:nowrap}
.stack>*+*{margin-top:10px}
.join .stack{margin:0 0 18px}
.actions{display:flex;flex-direction:column;gap:10px;margin:0 0 16px}
.actions>.button,.actions>form>button{width:100%}
.card.after{margin-top:18px}
details.help summary{cursor:pointer;font-weight:600}
details.help[open] summary{margin-bottom:8px}
details.help ul,ul.next{padding-left:20px;margin:0 0 10px}
details.help li,ul.next li{margin:0 0 6px}
details.help code{overflow-wrap:anywhere}
.on-phone{display:none}
@media (pointer:coarse){.on-computer{display:none}.on-phone{display:block}}
.ios-only,.ios .no-ios{display:none}
.ios .ios-only{display:block}
`;

/** The project's light look, over the pages' own style: the sand and paper theme with navy ink, the mint button, the
 * rounded system face, soft shadows and 20 px corners (the invite page, the page before the game in a browser, the code
 * pages and the messages; a hosted world's admin page too). A page's own style comes after it: the two rules for the
 * fields of such a page are strong enough to hold there. */
const SITE_CSS = `
:root{color-scheme:light;--bg:#f5eee5;--card:#fffbf6;--fg:#1c1f2c;--muted:#5a5e72;--line:#e2d5c3;--field:#9a8770;--accent:#5a41d1;--accent-fg:#fff;--ok:#0b7d63;--bad:#b22c41;--ink-2:#474c60;--sand-2:#eee5d9;--mint:#5ff5d2;--mint-2:#24d4a8;--mint-ink:#06221d}
html{background:var(--bg)}
body{min-height:100vh;min-height:100svh;font:16px/1.55 ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;background:radial-gradient(900px 520px at 12% -120px,rgba(255,180,107,.28),transparent 70%) no-repeat,radial-gradient(800px 480px at 92% 80px,rgba(95,245,210,.16),transparent 70%) no-repeat,radial-gradient(rgba(126,104,74,.14) 1px,transparent 1.2px) 0 0/24px 24px,var(--bg)}
main{max-width:540px;padding:40px 20px 64px}
a{color:var(--accent);font-weight:650;text-underline-offset:.18em}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:10px}
.brand{display:flex;align-items:center;gap:9px;font-size:.84rem;font-weight:800;letter-spacing:.08em;color:var(--ink-2);margin:0 0 24px}
.brand::before{content:"";width:18px;height:20px;flex:none;background:var(--mint);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
.center .brand{justify-content:center}
h1{font-size:clamp(1.9rem,6.5vw,2.4rem);font-weight:850;letter-spacing:-.035em;line-height:1.1;margin:0 0 12px;text-wrap:balance;overflow-wrap:anywhere}
h2{font-weight:800}
.lead{color:var(--ink-2);font-size:1.06rem;margin:0 0 22px}
.muted{color:var(--muted)}
.card{border:1px solid var(--line);border-radius:20px;padding:22px;margin:0 0 18px;box-shadow:0 1px 2px rgba(28,31,44,.05),0 8px 24px rgba(28,31,44,.07)}
label{font-weight:750}
.hint{color:var(--muted)}
input[type=text],input[type=time],select{font-size:16px;padding:12px 14px;border:1.5px solid var(--field);border-radius:14px;background:#fff;box-shadow:inset 0 1px 2px rgba(28,31,44,.05)}
input:focus-visible,select:focus-visible{outline:none;border-color:var(--accent);box-shadow:0 0 0 4px rgba(90,65,209,.22)}
input[readonly]{background:var(--sand-2);border-color:var(--sand-2);color:var(--ink-2)}
:root main :is(input[type=number],input:not([type]),td select,.inline select){background:#fff;border-color:var(--field)}
:root main :is(input[type=number],input:not([type]),td select,.inline select):focus-visible{border-color:var(--accent)}
button,.button{font-weight:750;line-height:1.2;padding:.78em 1.3em;border:0;border-radius:999px;background:var(--card);color:var(--fg);box-shadow:inset 0 0 0 1.5px var(--line),0 4px 0 var(--line);transition:transform .15s ease,box-shadow .15s ease;-webkit-tap-highlight-color:transparent}
button:hover,.button:hover{transform:translateY(-1px)}
button:active,.button:active{transform:translateY(3px);box-shadow:inset 0 0 0 1.5px var(--line),0 1px 0 var(--line)}
.primary{background:var(--mint);color:var(--mint-ink);box-shadow:0 4px 0 var(--mint-2),0 12px 26px -6px rgba(36,212,168,.55)}
.primary:active{box-shadow:0 1px 0 var(--mint-2),0 6px 14px -6px rgba(36,212,168,.5)}
.big{font-size:1.08rem;padding:.9em 1.5em}
.note{border:0;border-radius:14px;padding:12px 16px;margin:0 0 18px;background:#dcefff;color:#12406b;font-weight:600}
.note.bad{background:#ffe0e4;color:#7d1d2c}
.eyebrow{display:inline-block;margin:0 0 14px;padding:.42em .95em;border-radius:999px;background:var(--card);border:1px solid var(--line);font-size:.76rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-2)}
.join h1{font-size:clamp(2.3rem,9vw,3.2rem);margin-bottom:12px;overflow-wrap:anywhere}
.join .stack{margin:0 0 22px}
.join .row{justify-content:center;margin:0 0 20px}
.join .card{text-align:left}
.copy input{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.92rem}
.code{font:700 1.7rem/1.2 ui-monospace,"SF Mono",Menlo,Consolas,monospace;letter-spacing:.14em}
.qr{margin:26px auto 0}
.qr svg{width:190px;height:190px;padding:10px;border-radius:18px;background:#fff;border:1px solid var(--line);box-shadow:0 8px 24px rgba(28,31,44,.08)}
.qr figcaption{margin-top:10px}
form.card>button.primary,.stack>.primary{margin-top:4px}
@media (prefers-reduced-motion:reduce){button,.button{transition:none}}
`;

/** A whole page. `script` runs with the response's nonce (the only script the page has); `css` is added to the pages'
 * own style; `look: 'site'` puts the project's light look over it. `home`: the name under the page's icon on a phone's
 * home screen (the world's name; without it, the phone takes the title). */
export function shell(o: { title: string; nonce: string; body: string; script?: string; css?: string; look?: 'site'; home?: string }): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<meta name="referrer" content="${REFERRER_POLICY}"><title>${esc(o.title)}</title>${TAB_ICON}${HOME_ICON}${o.home ? homeName(o.home) : ''}<style nonce="${o.nonce}">${CSS}${o.look === 'site' ? SITE_CSS : ''}${o.css || ''}</style></head>`
    + `<body><main>${o.body}</main>${o.script ? `<script nonce="${o.nonce}">${o.script}</script>` : ''}</body></html>`;
}

/** How the office's pages show a time: the weekday, day, month and time of day, in the office's time zone. */
export const TIME_FORMAT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
/** A time as the office's pages show it ("Mon 7 Dec, 16:21"); the stored time where the zone is unknown. */
export function localTime(at: string, tz: string): string {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...TIME_FORMAT }).format(new Date(at)); }
  catch { return at.slice(0, 16).replace('T', ' '); }
}

/** Buttons with data-copy="<input id>" copy that field. */
/** Marks a page on an iPhone or an iPad (an iPad's Safari says Mac: it is the one with a touch screen), where the
 *  apps cannot open it: .ios-only and .no-ios show or hide by it. In the page, not by the request's User-Agent: a cache
 *  in front of the server keeps one copy of the page for every device. */
export const IOS_SCRIPT = `if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) document.documentElement.classList.add('ios');`;

export const COPY_SCRIPT = `for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', async () => {
  const f = document.getElementById(b.dataset.copy); const was = b.textContent;
  try { await navigator.clipboard.writeText(f.value); } catch { f.select(); document.execCommand('copy'); }
  b.textContent = 'Copied'; setTimeout(() => { b.textContent = was; }, 1500);
});`;

/** A link the pages may show: a path on this server, or an http(s) address (never javascript: or data:). */
export const safeHref = (h: string | undefined): string => (h && (/^\/(?!\/)/.test(h) || /^https?:\/\//i.test(h)) ? h : '');

/** The link that opens an office in the apps (the contract with them: agentoffice://connect?office=<URL>). */
export const appLink = (base: string): string => `agentoffice://connect?office=${encodeURIComponent(base)}`;

/** The buttons that open the office (the invite page, the setup's done page). On a computer, when the office opens in
 * a browser (`play`: /play/signin, or /play without sign-in), the browser comes first and biggest, then the app and its
 * download. On a phone (a touch screen; the office in a browser is made for computers) and where the office does not
 * open in a browser, the app and its download as before: `app` and `download` say what those buttons say there.
 * `world`: where the office's page at /world opens (world-page.ts worldLink), or by its `theme` a club's or a class's,
 * made for both: then it is the first button everywhere. In an office it is the only one, and the app, which nobody needs
 * there, is folded away below it (not at all on an iPhone, which has none). In a club and a class the others follow; the
 * page of the app then says that it is the app's, and in a club that it is the old one. `address`: the card with the
 * address that one gives the app. */
export function openButtons(o: { base: string; play?: string | null; world?: string | null; theme?: string; download?: string; app: string; downloadText: string; address?: string }): string {
  const play = safeHref(o.play || undefined), world = safeHref(o.world || undefined), download = safeHref(o.download);
  const folded = !!world && !speaksAsClub(o.theme);
  const own = world && !folded ? worldButton(world, o.theme) : '', first = world ? 'button' : 'button primary big';
  const phone = `${own}<a class="${first}" href="${esc(appLink(o.base))}">${esc(o.app)}</a>
${download ? `<a class="button" href="${esc(download)}">${esc(o.downloadText)}</a>` : ''}`;
  const ways = !play ? `<div class="stack">${phone}</div>` : `<div class="stack on-computer">${own}<a class="${first}" href="${esc(play)}">${!world || clubWord(o.theme) === 'class' ? 'Open in your browser' : isSportWorld(o.theme) ? 'The old app' : 'The app in your browser'}</a>
<a class="button" href="${esc(appLink(o.base))}">Open in the app</a>
${download ? `<a class="button" href="${esc(download)}">Download the app</a>` : ''}</div>
<div class="stack on-phone">${phone}</div>`;
  return folded ? `<div class="stack">${worldButton(world, o.theme)}</div>
<details class="help no-ios"><summary>The older app</summary>
${ways}${o.address ? `\n${o.address}` : ''}</details>` : `${ways}${o.address ? `\n${o.address}` : ''}`;
}

const worldButton = (href: string, theme?: string): string => `<a class="button primary big" href="${esc(href)}">Open the ${isSportWorld(theme) ? 'club' : clubWord(theme) === 'class' ? 'classroom' : 'office'}</a>\n`;

/** A plain message page (errors, "already set up"). `links`: [text, href] pairs; `brand`: the line at the top
 * (brand.ts; the product's name when not given). */
export function messagePage(o: { nonce: string; title: string; text: string; links?: Array<[string, string]>; bad?: boolean; brand?: string }): string {
  const links = (o.links || []).filter(([, h]) => safeHref(h)).map(([t, h]) => `<a href="${esc(h)}">${esc(t)}</a>`).join(' · ');
  return shell({ nonce: o.nonce, title: o.title, look: 'site', body: `${brandLine(o.brand ?? PRODUCT)}<h1>${esc(o.title)}</h1><p class="note${o.bad ? ' bad' : ''}">${esc(o.text)}</p>${links ? `<p>${links}</p>` : ''}` });
}

/** The page at an office's own address (/join, where / leads): public and free of secrets (the office's name and
 * address only). It is the invite of an office that keeps its own people. `home`: where they are kept elsewhere, their
 * page there (Runtime.peoplePage: a hosted world's page at its hub). Nobody new comes in by this page then, so it
 * welcomes who is in, and says where to go: the game, the board, and that page, which has the invite link. `play` and
 * `world`: where "Open in your browser" and "Open the office" ("Open the club", "Open the classroom") go, when the office
 * opens there (openButtons). */
export function joinPage(o: { nonce: string; office: string; base: string; download?: string; play?: string | null; world?: string | null; theme?: string; full?: string | null; home?: string | null }): string {
  const join = `${o.base}/join`, home = safeHref(o.home || undefined), world = safeHref(o.world || undefined), sport = isSportWorld(o.theme), club = speaksAsClub(o.theme);
  const qr = qrSvg(join, `QR code of ${join}`);
  // a sport world is for friends who play; a classroom for a class and its teacher, on the office's board (world.ts);
  // a full one says so before anyone installs anything
  const lead = sport ? `Your ${o.theme} club: move, log your active minutes and play matches with your friends.`
    : club ? (home ? 'Your class: a fast answer on its board, and an approval you are asked for, earn points.'
      : 'Your class: see who is here, and what is waiting for you.')
      : home ? 'Your team\'s office: a fast answer on its board, and an approval you are asked for, earn points.'
        : 'Your team\'s office: see who is working on what, and what is waiting for you.';
  // the apps' buttons; at a hosted world's own address an iPhone or an iPad (which has no app) gets the page at /world, or
  // else the board, first
  const page = !!world && !club, address = `<div class="card${home && !page ? ' no-ios' : ''}">
<label for="addr">${club ? (clubWord(o.theme) === 'class' ? 'Class' : 'Club') : 'Office'} address<span class="hint">For the app: paste it into the app's first screen and press Connect.</span></label>
<div class="copy"><input type="text" id="addr" readonly value="${esc(o.base)}"><button type="button" data-copy="addr">Copy</button></div>
</div>`;
  const apps = openButtons({ base: o.base, play: o.play, world, theme: o.theme, download: o.download, app: 'Open in Agent Office', downloadText: 'Download Agent Office', address: page ? address : undefined });
  // a club's or a classroom's page names the world (its heading), not the product (brand.ts)
  const body = `<div class="join center">
${club ? '' : brandLine(PRODUCT)}
<p class="eyebrow">${home ? 'Welcome to' : 'You are invited to'}</p>
<h1>${nameHtml(o.office)}</h1>
<p class="lead">${esc(lead)}</p>
${o.full && !home ? `<p class="note bad" role="status">${esc(o.full)}</p>` : ''}
${home ? `<div class="ios-only"><div class="stack">${world ? worldButton(world, o.theme) : ''}<a class="button${world ? '' : ' primary big'}" href="/board">Open the board</a>
<a class="button" href="${esc(home)}">People and the invite link</a></div>
<p class="muted">${page ? '' : `There is no iPhone or iPad app yet: your ${club ? clubWord(o.theme) : 'office'} is ${world ? 'in your browser and ' : ''}on its board page. `}To keep the board at hand: open it, then choose Add to Home Screen in Safari's Share menu.</p></div>
<div class="no-ios">${apps}
<div class="row"><a class="button" href="/board">Open the board</a>
<a class="button" href="${esc(home)}">People and the invite link</a></div></div>
<p class="muted">Not in it yet? ${esc(o.full || 'Ask someone in it for the invite link.')}</p>` : apps}
${page ? '' : `${address}
`}${qr ? `<figure class="qr${home ? ' no-ios' : ''}">${qr}<figcaption>Scan to open this page on your phone</figcaption></figure>` : ''}
</div>`;
  return shell({ nonce: o.nonce, title: home ? nameIn(o.office) : `Join ${nameIn(o.office)}`, body, script: `${IOS_SCRIPT}\n${COPY_SCRIPT}`, look: 'site', home: o.office });
}

/** The page of the sign-in with a code: the person checks (or types) the code, then signs in with GitHub. */
export function devicePage(o: { nonce: string; office: string; code: string; csrf: string; error?: string; brand?: string }): string {
  return shell({
    nonce: o.nonce, title: `Sign in to ${nameIn(o.office)}`, look: 'site', body: `${brandLine(o.brand ?? PRODUCT)}
<h1>Sign in to ${nameHtml(o.office)}</h1>
<p class="lead">Type the code your Agent Office app shows. Only go on if you started this sign-in yourself, on a device you hold: someone who sends you a code is trying to sign in as you.</p>
${o.error ? `<p class="note bad">${esc(o.error)}</p>` : ''}
<form method="post" action="/oauth/device" class="card">
<input type="hidden" name="csrf" value="${esc(o.csrf)}">
<label for="code">Code</label>
<input type="text" id="code" name="user_code" class="code" value="${esc(o.code)}" autocomplete="off" autocapitalize="characters" spellcheck="false" required maxlength="20">
<p></p><button class="primary big">Continue with GitHub</button>
</form>`,
  });
}

/** Back from GitHub, before a sign-in with a code goes through: who the person signs in as, and when and from where
 * the sign-in was asked for. Approve or Deny (the token is also in a cookie of this browser). */
export function deviceConfirmPage(o: { nonce: string; office: string; code: string; login: string; name: string | null; from: string; ago: string; token: string; brand?: string }): string {
  return shell({
    nonce: o.nonce, title: `Sign in to ${nameIn(o.office)}?`, look: 'site', body: `${brandLine(o.brand ?? PRODUCT)}
<h1>Sign in the app with code <span class="nb">${esc(o.code)}</span> as @${esc(o.login)}?</h1>
<p class="lead">An Agent Office app asked to sign in to ${nameHtml(o.office)} ${esc(o.ago)}, from the address ${esc(o.from)}. It shows the code <b class="nb">${esc(o.code)}</b>.</p>
<p class="note">Approve only if you started this sign-in yourself and your device shows this code. If someone sent you the code, press Deny.</p>
<form method="post" action="/oauth/device/confirm" class="card">
<input type="hidden" name="token" value="${esc(o.token)}">
<p>You are <b>${nameHtml(o.name || o.login)}</b> (@${esc(o.login)} on GitHub).</p>
<div class="stack"><button class="primary big" name="action" value="approve">Approve</button><button class="big wide" name="action" value="deny">Deny</button></div>
</form>`,
  });
}

/** After a sign-in with a code: done (or not), go back to the app. */
export function deviceDonePage(o: { nonce: string; ok: boolean; text: string; title?: string; brand?: string }): string {
  return messagePage({ nonce: o.nonce, title: o.title || (o.ok ? 'You are signed in' : 'The sign-in did not go through'), text: o.text, bad: !o.ok, brand: o.brand });
}
