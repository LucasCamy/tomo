import { readCode } from './login';

let code = '';
try { code = readCode(location.href, location.origin + '/social.html'); }
catch { /* O painel de origem explica a falha sem repetir dados da URL. */ }
history.replaceState(null, '', '/social.html');
window.opener?.postMessage({ type: 'tomo-social', code }, location.origin);
