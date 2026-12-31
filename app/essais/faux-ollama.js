/* Un faux Ollama, pour les essais : il répond toujours la même chose à la même phrase. Jamais installé avec l'application.
   require('./faux-ollama.js')(port) → { recu, charges, fermer } ; « recu » garde chaque demande de conversation, « charges() » dit les modèles en mémoire. */
const http = require('http');
module.exports = (port = 11434) => new Promise((pret, rate) => {
  const recu = [], modeles = [{ name: 'essai:12b', model: 'essai:12b', size: 8.1e9, details: { family: 'essai', parameter_size: '12B' } }, { name: 'essai-embed:300m', model: 'essai-embed:300m', size: 6e8, details: { family: 'bert' } }];
  /* Comme le vrai : une demande charge le modèle, « keep_alive: 0 » le retire une fois la réponse finie */
  const charges = new Map(), charger = (d) => { if (!d.model) return; if (d.keep_alive === 0) charges.delete(d.model); else charges.set(d.model, (d.options || {}).num_ctx || (charges.get(d.model) || 8192)); };
  const outil = (name, args) => ({ role: 'assistant', content: '', tool_calls: [{ function: { name, arguments: args } }] }), dit = (content) => ({ role: 'assistant', content });
  /* Une réponse à la forme demandée : ce qu'une image « montre » ou un résumé ; tout le reste vide */
  const remplir = (f, nom, t) => { if (!f || typeof f !== 'object') return {}; if (f.enum) return f.enum[0];
    return f.type === 'object' ? Object.fromEntries(Object.keys(f.properties || {}).map((k) => [k, remplir(f.properties[k], k, t)])) : f.type === 'array' ? [] : f.type === 'boolean' ? false : /number|integer/.test(f.type) ? 0 : nom === 'texte' && t.length > 200 ? t : { texte: 'PLAN DE SERRE', vu: 'Un dessin de serre.', resume: 'Un essai de lecture.' }[nom] || ''; };
  /* Ce que « pense » le faux modèle : la dernière phrase, et les outils qu'on lui donne */
  const penser = (d) => {
    const tout = d.messages.map((x) => x.content).join('\n');
    if (d.format && d.format.properties && d.format.properties.a_refaire) return dit(JSON.stringify({ a_refaire: 'personne', raison: '', resultat: 'Trois serres, et leurs défauts.' }));
    const noms = (d.tools || []).map((o) => o.function.name), m = d.messages.filter((x) => x.role === 'user').pop(), t = m ? m.content : '';
    if (d.format) return dit(JSON.stringify(remplir(d.format, '', m && m.images && m.images.length ? '' : t)));
    if (noms.includes('confier') && /dossier sur les serres/i.test(t)) return { role: 'assistant', content: '', tool_calls: [['Chercheur', 'Cherche trois modèles de serre.'], ['Lecteur', 'Résume les défauts de ces serres.']].map(([agent, quoi]) => ({ function: { name: 'confier', arguments: { agent, quoi } } })) };
    if (/arrosoir/i.test(t)) return dit(/Il manque le prix/.test(tout) ? 'Un arrosoir, 12 euros.' : 'Un arrosoir vert.');
    if (noms.includes('confier') && /compare/i.test(t)) return outil('confier', { agent: 'Comparateur', quoi: 'Comparer le vélo bleu et le vélo rouge.' });
    if (noms.includes('proposer_agent') && /améliore/i.test(t)) return outil('proposer_agent', { nom: 'Comparateur', role: 'Compare des objets et cite les prix.', raison: 'Tu demandes souvent les prix.' });
    if (noms.includes('commande_jarvis') && /rappelle/i.test(t)) return outil('commande_jarvis', { phrase: 'ajoute une tâche appeler le garage à 18h' });
    if (/vélo/i.test(t)) return dit('Le vélo bleu est plus léger.');
    return dit('Bonjour, je suis JARVIS.');
  };
  const s = http.createServer((q, r) => {
    const morceaux = []; q.on('data', (x) => morceaux.push(x)); q.on('end', () => {
      let d = {}; try { d = JSON.parse(Buffer.concat(morceaux).toString('utf8') || '{}'); } catch (e) { /* rien */ }
      const json = (x) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(x)); };
      if (q.url === '/api/tags') return json({ models: modeles });
      if (q.url === '/api/version') return json({ version: '0.0.0' });
      if (q.url === '/api/ps') return json({ models: modeles.filter((m) => charges.has(m.name)).map((m) => ({ name: m.name, model: m.name, size: m.size, size_vram: m.size, context_length: charges.get(m.name) })) });
      if (q.url === '/api/show') return json(/embed/.test(d.model) ? { capabilities: ['embedding'], model_info: {} } : { capabilities: ['completion', 'tools', 'vision', 'thinking'], model_info: { 'general.architecture': 'essai', 'essai.context_length': 131072, 'essai.block_count': 40, 'essai.embedding_length': 3840, 'essai.attention.head_count': 16, 'essai.attention.head_count_kv': 8 } });
      if (['/api/generate', '/api/embed', '/api/chat'].includes(q.url)) charger(d);
      if (q.url === '/api/embed') return json({ embeddings: [].concat(d.input || '').map((t) => [1, String(t).length % 7, 1, 0]) });
      if (q.url !== '/api/chat') return json({ done: true, response: '' });
      recu.push(d); const m = penser(d); r.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      r.write(JSON.stringify({ message: m, done: false }) + '\n');
      r.end(JSON.stringify({ message: { role: 'assistant', content: '' }, done: true, eval_count: 9, eval_duration: 2e8, prompt_eval_count: 40, prompt_eval_duration: 1e8, load_duration: 1e6 }) + '\n');
    });
  });
  s.on('error', rate); s.listen(port, '127.0.0.1', () => pret({ recu, charges: () => [...charges.keys()], fermer: () => new Promise((f) => { s.closeAllConnections && s.closeAllConnections(); s.close(f); }) }));
});
