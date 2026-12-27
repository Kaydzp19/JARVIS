// De faux Codex et Grok, pour les essais. Premier argument : le défaut à imiter ; ensuite, les vrais arguments.
const fs = require('fs'), path = require('path'), [, , mode, trace, ...a] = process.argv;
const dire = o => console.log(JSON.stringify(o));
const cles = Object.keys(process.env).filter(k => /^(OPENAI|CODEX|XAI|GROK)_/.test(k)).sort();
const noter = o => fs.appendFileSync(trace, JSON.stringify(o) + '\n');
if (a[0] === 'login') { console.error(mode === 'cle' ? 'API key configured - ***' : mode === 'dehors' ? 'Not logged in' : 'Logged in using ChatGPT'); process.exit(mode === 'dehors' ? 1 : 0); }
if (a[0] === 'whoami') { console.log(mode === 'dehors' ? 'Not logged in' : 'Logged in as essai@exemple.fr'); process.exit(0); }
if (a[0] === 'models') { console.log('You are logged in with grok.com.\n\nDefault model: grok-4.5\n\nAvailable models:\n  * grok-4.5 (default)\n  - grok-4.6\n'); process.exit(0); }
if (a[0] === 'debug') { if (mode === 'sans_catalogue') process.exit(1); dire({ models: [{ slug: 'gpt-a', visibility: 'list', tool_mode: 'code_mode_only', shell_type: 'unified_exec', apply_patch_tool_type: 'freeform', experimental_supported_tools: ['clock'], supports_search_tool: true, context_window: 9 }, { slug: 'gpt-cache', visibility: 'hide' }, { slug: '--mal', visibility: 'list' }] }); process.exit(0); }
const grok = a.includes('--prompt-file');
const fini = q => {
  const cat = a.find(x => x.startsWith('model_catalog_json='));
  noter({ catalogue: cat && JSON.parse(fs.readFileSync(JSON.parse(cat.slice(19)), 'utf8')), a, q, cwd: process.cwd(), dossier: fs.readdirSync('.'), cles, consigne: grok ? fs.readFileSync('consigne.txt', 'utf8') : '', reglages: grok ? fs.readFileSync(path.join(process.env.GROK_HOME, 'config.toml'), 'utf8') : '' });
  if (mode === 'vieux') { console.error("error: unexpected argument '--ephemeral' found"); process.exit(2); }
  if (mode === 'limite') { dire(grok ? { type: 'error', message: 'usage limit for essai@exemple.fr' } : { type: 'turn.failed', error: { message: 'You have hit your usage limit, essai@exemple.fr' } }); process.exit(1); }
  if (mode === 'coupe') { if (!grok) dire({ type: 'item.completed', item: { type: 'agent_message', text: 'début' } }); process.exit(0); }
  if (mode === 'lent') { noter({ pid: process.pid }); return setInterval(() => {}, 1000); }
  if (grok) {
    if (mode !== 'cachottier') dire({ type: 'available_commands', tools: mode === 'outils' ? ['read_file'] : [], commands: ['compact'] });
    console.log('Hooks loaded.');
    if (mode === 'agit') { dire({ type: 'tool_call', toolName: 'run_terminal_command' }); return setInterval(() => {}, 1000); }
    dire({ type: 'thought', data: 'secret' }); dire({ type: 'text', data: 'Bon' }); dire({ type: 'text', data: 'jour' });
    dire({ type: 'end', stopReason: 'end_turn', usage: { input_tokens: 5, cache_read_input_tokens: 2, output_tokens: 3 } });
  } else {
    dire({ type: 'thread.started' }); dire({ type: 'item.completed', item: { type: 'error', message: 'attention' } });
    if (mode === 'agit') { dire({ type: 'item.started', item: { type: 'command_execution', command: 'dir' } }); return setInterval(() => {}, 1000); }
    if (mode === 'nouveau') dire({ type: 'item.completed', item: { type: 'un_genre_inconnu' } });
    dire({ type: 'item.completed', item: { type: 'agent_message', text: 'Bonjour' } });
    dire({ type: 'turn.completed', usage: { input_tokens: 7, output_tokens: 3 } });
  }
};
if (grok) fini(fs.readFileSync('question.txt', 'utf8')); else { let q = ''; process.stdin.on('data', d => q += d).on('end', () => fini(q)); }
