'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const HTML = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8')
  // tira <link> externos (fontes/manifest) pra jsdom não tentar buscar
  .replace(/<link\b[^>]*>/g, '');

// Cria uma janela nova com o app carregado e os efeitos de rede neutralizados.
function freshWindow() {
  const dom = new JSDOM(HTML, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://terco.test/',
    beforeParse(w) {
      const spoken = [];
      w.__spoken = spoken;
      w.SpeechSynthesisUtterance = function (t) { this.text = t; };
      w.speechSynthesis = {
        speaking: false,
        cancel() {},
        getVoices() { return [{ name: 'Luca', lang: 'it-IT' }, { name: 'Alice', lang: 'it-IT' }]; },
        speak(u) { spoken.push(u.text); if (u.onstart) u.onstart(); if (u.onend) u.onend(); }
      };
    }
  });
  return dom.window;
}

test('latinForSpeech: æ vira e, ti+vogal vira tsi e gn vira nh, mas não depois de s/t/x', () => {
  const w = freshWindow();
  const f = w.latinForSpeech;
  assert.strictEqual(f('cælum'), 'celum');
  assert.strictEqual(f('Hevæ'), 'Heve');
  assert.strictEqual(f('grátia'), 'grátsia');       // ti -> tsi
  assert.match(f('tentatiónem'), /tentatsiónem/);
  assert.strictEqual(f('hóstia'), 'hóstia');        // sti não muda
  assert.strictEqual(f('regnum'), 'renhum');        // gn -> nh
  assert.strictEqual(f('Magnificat'), 'Manhificat');
});

test('chunks: frase curta fica inteira, texto longo quebra em pedaços <= ~180', () => {
  const w = freshWindow();
  const curto = w.chunks('Pai nosso, que estais nos céus. Amém.');
  assert.strictEqual(curto.length, 1);

  const credo = w.PRAYERS.credo.pt;
  const partes = w.chunks(credo);
  assert.ok(partes.length > 1, 'credo deve quebrar em várias partes');
  for (const p of partes) assert.ok(p.length <= 185, 'pedaço grande demais: ' + p.length);
  // nada se perde: todas as palavras seguem presentes
  const normal = s => s.replace(/\s+/g, ' ').trim();
  assert.strictEqual(normal(partes.join(' ')), normal(credo));
});

test('build terço: 5 início + 20 de dezenas + 2 final; 5 dezenas e 5 mistérios', () => {
  const w = freshWindow();
  w.S.mode = 'terco'; w.S.set = 'dolorosos';
  const st = w.build();
  assert.strictEqual(st.length, 7 + 20 + 5 + 5); // +5 jaculatórias (sugestão automática, uma por dezena)
  const jacs = st.filter(x => x.k && x.k.indexOf('jac') === 0);
  assert.strictEqual(jacs.length, 5);
  const dezenas = st.filter(x => x.k === 'ave' && x.count === 10);
  assert.strictEqual(dezenas.length, 5);
  const misterios = st.filter(x => x.announce);
  assert.strictEqual(misterios.length, 5);
  // total de Ave-Marias: 3 (início) + 5*10
  const aves = st.filter(x => x.k === 'ave').reduce((n, x) => n + x.count, 0);
  assert.strictEqual(aves, 53);
});

test('build rosário: 4 conjuntos => 20 dezenas, 20 mistérios, 203 Ave-Marias', () => {
  const w = freshWindow();
  w.S.mode = 'rosario';
  const st = w.build();
  assert.strictEqual(st.length, 7 + 4 * 20 + 5 + 4 * 5); // +4*5 jaculatórias (sugestão automática por conjunto)
  assert.strictEqual(st.filter(x => x.k && x.k.indexOf('jac') === 0).length, 20);
  assert.ok(st.some(x => x.k === 'pelosinal'), 'tem a intro Pelo sinal da Santa Cruz');
  assert.ok(st.some(x => x.k === 'gracas'), 'tem Infinitas graças');
  const dezenas = st.filter(x => x.k === 'ave' && x.count === 10);
  assert.strictEqual(dezenas.length, 20);
  const misterios = st.filter(x => x.announce);
  assert.strictEqual(misterios.length, 20);
  const aves = st.filter(x => x.k === 'ave').reduce((n, x) => n + x.count, 0);
  assert.strictEqual(aves, 3 + 20 * 10);
  // cada conjunto marca o seu primeiro mistério
  assert.strictEqual(st.filter(x => x.firstOfSet).length, 4);
});

test('BY_DAY: sexta-feira (índice 5) reza os Dolorosos', () => {
  const w = freshWindow();
  assert.strictEqual(w.BY_DAY.length, 7);
  assert.strictEqual(w.BY_DAY[5], 'dolorosos');
  assert.strictEqual(w.BY_DAY[0], 'gloriosos'); // domingo
});

test('icsText: evento diário às 20:10 com vírgula escapada', () => {
  const w = freshWindow();
  const ics = w.icsText();
  assert.match(ics, /DTSTART:\d{8}T201000/);
  assert.match(ics, /RRULE:FREQ=DAILY/);
  assert.match(ics, /Boa noite/);
  assert.match(ics, /BEGIN:VALARM/);
});

test('icsText respeita o horário escolhido', () => {
  const w = freshWindow();
  w.S.remTime = '06:30';
  const ics = w.icsText();
  assert.match(ics, /DTSTART:\d{8}T063000/);
  assert.match(ics, /DTEND:\d{8}T065000/);
});

test('delayFor escala com o ritmo (pace)', () => {
  const w = freshWindow();
  w.S.mode = 'terco'; w.S.set = 'gozosos'; w.STEPS = w.build(); w.S.i = 0;
  w.S.pace = 1; const base = w.delayFor();
  w.S.pace = 2; assert.strictEqual(w.delayFor(), base * 2);
});

test('liturgia: 90 passagens, seções temáticas e lookup por id', () => {
  const w = freshWindow();
  assert.strictEqual(w.LITURGIA.length, 90);
  // toda passagem tem latim e tradução e ref
  w.LITURGIA.forEach(x => { assert.ok(x.la && x.la.length > 20, x.id + ' sem latim'); assert.ok(x.pt && x.pt.length > 20, x.id + ' sem pt'); assert.ok(x.ref && x.tit, x.id + ' sem ref/tit'); });
  assert.strictEqual(w.litById('cor13').tit, 'Hino à caridade');
  assert.strictEqual(w.litById('prodigo').tit, 'O filho pródigo');
  assert.strictEqual(w.litById('davigolias').tit, 'Davi e Golias');
  assert.strictEqual(w.litById('pentecostes').tit, 'Pentecostes');
  assert.strictEqual(w.litById('mandamentos').tit, 'Os Dez Mandamentos');
  assert.strictEqual(w.litById('jose').tit, 'José e seus irmãos');
  // passagens novas do lote (plano de 1 ano)
  assert.strictEqual(w.litById('salmo50').tit, 'Miserere: o salmo do coração contrito');
  assert.strictEqual(w.litById('magnificat').tit, 'Magnificat: o cântico de Maria');
  assert.strictEqual(w.litById('calvario').tit, 'Junto à cruz: está consumado');
  assert.strictEqual(w.litById('joao4').tit, 'Deus é amor');
  // seção de Gênesis começa pela Criação (ordem cronológica)
  assert.strictEqual(w.LITORDER.find(s => s.lbl === 'Gênesis: origens e patriarcas').ids[0], 'genesis');
  assert.strictEqual(w.litById('inexistente'), null);
  // ids únicos
  const ids = w.LITURGIA.map(x => x.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  // LITORDER cobre exatamente todas as passagens, sem fantasmas nem órfãs
  const inOrder = [].concat(...w.LITORDER.map(s => s.ids));
  assert.strictEqual(inOrder.length, 90);
  assert.strictEqual(new Set(inOrder).size, 90);
  inOrder.forEach(id => assert.ok(w.litById(id), 'LITORDER id inexistente: ' + id));
  ids.forEach(id => assert.ok(inOrder.indexOf(id) >= 0, 'passagem fora de LITORDER: ' + id));
  // nenhuma seção ultrapassa 10 passagens
  w.LITORDER.forEach(s => assert.ok(s.ids.length <= 10, 'seção grande demais: ' + s.lbl));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Parábolas'));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Gênesis: origens e patriarcas'));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Êxodo e a conquista'));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Juízes, reis e profetas'));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Salmos e sabedoria'));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Vozes dos profetas'));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Paixão e Ressurreição'));
  assert.ok(w.LITORDER.some(s => s.lbl === 'Atos dos Apóstolos'));
});

test('plano de 1 ano (formato Missa): 52 semanas com 4 encaixes e progresso persiste', () => {
  const w = freshWindow();
  assert.strictEqual(w.WEEKS.length, 52);
  const salmos = new Set(['salmo1', 'salmo22', 'salmo50', 'salmo90', 'salmo102', 'salmo120', 'salmo129']);
  const evSet = new Set();
  const secAtosSet = new Set();
  w.WEEKS.forEach((wk, i) => {
    assert.strictEqual(wk.n, i + 1, 'semana numerada errada');
    assert.ok(wk.t && wk.t.length > 2, 'semana sem tema');
    // 1ª leitura: passagem do Antigo Testamento (não salmo)
    const pri = w.litById(wk.pri);
    assert.ok(pri && pri.g === 'at' && !salmos.has(wk.pri), 'semana ' + wk.n + ': 1ª leitura inválida');
    // Salmo responsorial
    assert.ok(salmos.has(wk.sal), 'semana ' + wk.n + ': salmo inválido');
    // 2ª leitura: carta (id da Liturgia) ou capítulo real de Atos ('atos:N', 1..28)
    const an = w.secAtos(wk.sec);
    if (an) { assert.ok(an >= 1 && an <= 28 && w.atosChap(an), 'semana ' + wk.n + ': capítulo de Atos inválido'); secAtosSet.add(an); }
    else { assert.ok(w.litById(wk.sec), 'semana ' + wk.n + ': 2ª leitura inexistente'); }
    // Evangelho: um capítulo de João (1..21) girando a cada semana
    assert.ok(wk.ev >= 1 && wk.ev <= 21 && w.joaoChap(wk.ev), 'semana ' + wk.n + ': evangelho inválido');
    evSet.add(wk.ev);
  });
  // o Evangelho percorre todos os 21 capítulos de João ao longo do ano
  assert.strictEqual(evSet.size, 21);
  // a 2ª leitura percorre os 28 capítulos de Atos de verdade
  assert.strictEqual(secAtosSet.size, 28);
  // progresso: planSet/planGet via localStorage
  w.planSet(5, [1, 2, 3]);
  const ps = w.planGet();
  assert.strictEqual(ps.w, 5);
  assert.strictEqual(JSON.stringify(ps.f), JSON.stringify([1, 2, 3]));
  // semana fora do intervalo é normalizada
  w.localStorage.setItem('terco_plano_sem', '999');
  assert.strictEqual(w.planGet().w, 52);
  w.localStorage.setItem('terco_plano_sem', '0');
  assert.strictEqual(w.planGet().w, 1);
});

test('Ordinário da Missa (latim): seções do rito e Cânon Romano presentes', () => {
  const w = freshWindow();
  assert.ok(Array.isArray(w.ORDOLA) && w.ORDOLA.length === 5, 'ORDOLA deveria ter 5 seções');
  const titles = w.ORDOLA.map(s => s.t);
  ['Ritos Iniciais', 'Liturgia da Palavra', 'Liturgia da Eucaristia', 'Rito da Comunhão', 'Ritos Finais']
    .forEach(t => assert.ok(titles.includes(t), 'falta seção ' + t));
  const allText = w.ORDOLA.map(s => s.items.map(it => it.p || it.h || it.n || '').join(' ')).join(' ');
  // narrativa da instituição (consagração) em latim de domínio público
  assert.ok(allText.includes('Qui prídie quam paterétur'), 'falta o Qui pridie');
  assert.ok(allText.includes('HOC EST ENIM CORPUS MEUM'), 'falta a consagração do pão');
  assert.ok(allText.includes('HIC EST ENIM CALIX SÁNGUINIS MEI'), 'falta a consagração do cálice');
  // textos fixos conhecidos
  assert.ok(allText.includes('Confíteor Deo omnipoténti'), 'falta o Confiteor');
  assert.ok(allText.includes('Credo in unum Deum'), 'falta o Credo');
  assert.ok(allText.includes('Sanctus, Sanctus, Sanctus'), 'falta o Sanctus');
  assert.ok(allText.includes('Pater noster'), 'falta o Pater noster');
  assert.ok(allText.includes('Agnus Dei'), 'falta o Agnus Dei');
  // o leitor renderiza o Ordinário
  w.S.view = 'ordo'; w.render();
  assert.strictEqual(w.document.querySelector('.litname').textContent, 'Ordinário da Missa');
  assert.ok(w.document.body.innerHTML.includes('HOC EST ENIM CORPUS MEUM'), 'reader sem a consagração');
});

test('Ordinário: todo trecho (p) tem áudio próprio e botão de play', () => {
  const w = freshWindow();
  const pItems = [].concat(...w.ORDOLA.map(s => s.items)).filter(it => it.p);
  // todo trecho de oração tem um id (= arquivo de áudio audio/la/ordo/<id>.mp3)
  pItems.forEach(it => assert.ok(it.id && /^[a-z]+$/.test(it.id), 'trecho sem id de áudio: ' + (it.p || '').slice(0, 30)));
  const ids = pItems.map(it => it.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'ids de áudio duplicados');
  assert.ok(ids.length >= 20, 'poucos trechos com áudio');
  // player único no topo + um trecho clicável por oração
  w.S.view = 'ordo'; w.render();
  assert.ok(w.document.getElementById('ordoallBtn'), 'falta o player único do Ordinário');
  assert.strictEqual(w.document.querySelectorAll('.ordorow').length, ids.length);
  assert.ok(typeof w.ordoAllPlay === 'function', 'falta ordoAllPlay');
  assert.ok(typeof w.ordoRowPlay === 'function', 'falta ordoRowPlay');
  // a sequência do player cobre todos os trechos, na ordem
  assert.strictEqual(w.ordoSeq().length, ids.length, 'sequência do player não bate com os trechos');
  assert.strictEqual(JSON.stringify(w.ordoSeq().map(x => x.id)), JSON.stringify(ids), 'ordem da sequência errada');
});

test('Oração de São Bento: latim + português e leitor com áudio', () => {
  const w = freshWindow();
  assert.ok(w.BENTO && w.BENTO.la && w.BENTO.pt, 'falta BENTO');
  assert.ok(w.BENTO.la.includes('Crux sacra sit mihi lux'), 'latim errado');
  assert.ok(w.BENTO.la.includes('Vade retro'), 'falta Vade retro');
  assert.ok(w.BENTO.pt.length > 20, 'falta tradução');
  w.S.view = 'bento'; w.render();
  assert.strictEqual(w.document.querySelector('.litname').textContent, 'Oração de São Bento');
  assert.ok(w.document.getElementById('bentoplayBtn'), 'falta botão de áudio');
  assert.ok(w.document.querySelector('.litpt').textContent.length > 20, 'falta PT no leitor');
  // card de acesso na aba Liturgia
  w.S.view = 'liturgia'; w.render();
  assert.ok([...w.document.querySelectorAll('.joaobox')].some(b => b.textContent.includes('Oração de São Bento')), 'falta o card de São Bento');
});

test('Jaculatórias: São Bento e Cordeiro de Deus selecionáveis, com áudio PT e LA', () => {
  const w = freshWindow();
  assert.ok(w.JAC_IDS.includes('bento'), 'São Bento não está nas jaculatórias');
  assert.ok(w.JAC_IDS.includes('comCordeiro'), 'Cordeiro de Deus não está nas jaculatórias');
  assert.ok(w.PRAYERS.bento && w.PRAYERS.bento.la.includes('Crux sacra'), 'falta a oração de São Bento em PRAYERS');
  assert.ok(w.PRAYERS.comCordeiro && /Agnus Dei/.test(w.PRAYERS.comCordeiro.la), 'falta o Cordeiro em PRAYERS');
  // áudio existe nos dois idiomas (clipUrl aponta para arquivos reais)
  w.S.voice = 'm';
  w.S.lang = 'la'; assert.strictEqual(w.clipUrl('bento'), 'audio/la/bento.mp3');
  w.S.lang = 'pt'; assert.strictEqual(w.clipUrl('bento'), 'audio/m/bento.mp3');
  w.S.lang = 'la'; assert.strictEqual(w.clipUrl('comCordeiro'), 'audio/la/comCordeiro.mp3');
  w.S.lang = 'pt'; assert.strictEqual(w.clipUrl('comCordeiro'), 'audio/m/comCordeiro.mp3');
  // trechos da Missa como jaculatória (texto enxuto + áudio PT e LA próprios)
  ['jacPaz','jacDigno','jacVida'].forEach(id => {
    assert.ok(w.JAC_IDS.includes(id), id + ' não está nas jaculatórias');
    assert.ok(w.PRAYERS[id] && w.PRAYERS[id].pt && w.PRAYERS[id].la, 'falta ' + id + ' em PRAYERS');
    w.S.lang = 'la'; assert.strictEqual(w.clipUrl(id), 'audio/la/' + id + '.mp3');
    w.S.lang = 'pt'; assert.strictEqual(w.clipUrl(id), 'audio/m/' + id + '.mp3');
  });
  // "paz e a unidade" com a abertura (dissestes aos Apóstolos) e o fecho
  assert.ok(/dissestes aos vossos Apóstolos/.test(w.PRAYERS.jacPaz.pt), 'falta a abertura da paz');
  assert.ok(w.PRAYERS.jacPaz.pt.includes('a paz e a unidade'), 'paz/unidade incompleto');
  assert.ok(/não sou digno/.test(w.PRAYERS.jacDigno.pt), 'não sou digno errado');
  assert.ok(/vida eterna/.test(w.PRAYERS.jacVida.pt), 'palavras de vida eterna erradas');
  // aparecem no seletor personalizado de jaculatórias
  w.S.lang = 'pt'; w.jacListOpen = true; w.S.view = 'settings'; w.render();
  const labels = [...w.document.querySelectorAll('[data-act^="jac-"]')].map(b => b.textContent);
  assert.ok(labels.some(t => /São Bento|santa cruz/.test(t)) || [...w.document.querySelectorAll('[data-act="jac-bento"]')].length === 1, 'São Bento não aparece no seletor');
  assert.strictEqual([...w.document.querySelectorAll('[data-act="jac-comCordeiro"]')].length, 1, 'Cordeiro não aparece no seletor');
});

test('Aprender: botão de avanço e botão de ouvir são separados (fim não vira "Ouvir tudo")', () => {
  const w = freshWindow();
  const setKey = Object.keys(w.LEARN)[0];
  const n = w.LEARN[setKey].phrases.length;
  w.S.view = 'learn'; w.S.learnSet = setKey;
  // frase do meio (ou primeira): avançar e ouvir-tudo coexistem, avançar habilitado
  w.S.li = 0; w.render();
  const next0 = w.document.querySelector('[data-act="lnext"]');
  const all0 = w.document.querySelector('[data-act="lall"]');
  const play0 = w.document.querySelector('[data-act="lplay"]');
  assert.ok(next0 && all0 && play0, 'avançar, ouvir-tudo e ouvir devem coexistir');
  assert.ok(!next0.disabled, 'na 1ª frase o avançar fica habilitado');
  // última frase: avançar continua existindo (desabilitado), ouvir-tudo segue separado
  w.S.li = n - 1; w.render();
  const nextL = w.document.querySelector('[data-act="lnext"]');
  const allL = w.document.querySelector('[data-act="lall"]');
  assert.ok(nextL && nextL.disabled, 'na última frase o avançar existe e fica desabilitado');
  assert.ok(allL, 'ouvir-tudo continua sendo um botão separado na última frase');
});

test('navbar: aba Devoções oculta por padrão e ativável por S.showDevo', () => {
  const w = freshWindow();
  assert.strictEqual(w.S.showDevo, false);
  let nav = w.navBar();
  assert.ok(nav.indexOf('go-devocoes') < 0, 'Devoções não deveria aparecer por padrão');
  assert.ok(nav.indexOf('go-ordo') >= 0, 'aba Missa (Ordinário) deveria aparecer por padrão');
  assert.ok((nav.match(/class="navitem"/g) || []).length === 6, 'deveria ter 6 abas por padrão');
  w.S.showDevo = true;
  nav = w.navBar();
  assert.ok(nav.indexOf('go-devocoes') >= 0, 'Devoções deveria aparecer quando ligada');
  assert.ok((nav.match(/class="navitem"/g) || []).length === 7, 'deveria ter 7 abas com Devoções');
});

test('Evangelho de João: 21 capítulos em latim, flags de áudio e lookup', () => {
  const w = freshWindow();
  assert.strictEqual(w.JOAO.length, 21);
  w.JOAO.forEach((ch, i) => {
    assert.strictEqual(ch.n, i + 1, 'capítulo numerado errado');
    assert.ok(Array.isArray(ch.v) && ch.v.length >= 1, 'capítulo sem versículos: ' + ch.n);
    ch.v.forEach(v => { assert.ok(v.length === 2 && typeof v[1] === 'string' && v[1].length > 3, 'versículo malformado em ' + ch.n); });
    assert.ok(ch.a === 0 || ch.a === 1, 'flag de áudio inválida');
  });
  // totais de versículos conhecidos do Evangelho de João
  assert.strictEqual(w.JOAO[0].v.length, 51); // cap 1
  assert.strictEqual(w.JOAO[2].v.length, 36); // cap 3 (Nicodemos)
  assert.strictEqual(w.JOAO.reduce((s, c) => s + c.v.length, 0), 879);
  // primeiro versículo exato (Vulgata)
  assert.strictEqual(w.JOAO[0].v[0][0], '1');
  assert.ok(w.JOAO[0].v[0][1].indexOf('In principio erat Verbum') === 0);
  // todos os 21 capítulos têm áudio (14, 15 e 21 foram completados)
  const comAudio = w.JOAO.filter(c => c.a === 1).map(c => c.n);
  assert.strictEqual(comAudio.length, 21);
  [14, 15, 21].forEach(n => assert.strictEqual(w.joaoChap(n).a, 1, 'cap ' + n + ' deveria ter áudio'));
  assert.strictEqual(w.joaoChap(99), null);
});

test('Evangelho de João: leitor renderiza lista, capítulo e botão de áudio', () => {
  const w = freshWindow();
  w.S.view = 'joao'; w.joaoSel = null; w.render();
  assert.strictEqual(w.document.querySelectorAll('.joaocap').length, 21);
  assert.strictEqual(w.document.querySelectorAll('.joadot').length, 21); // todos com áudio
  // capítulo com áudio mostra botão
  w.joaoSel = 1; w.render();
  assert.ok(w.document.getElementById('joaoplayBtn'), 'cap 1 deveria ter botão de áudio');
  assert.ok(w.document.querySelector('.joabody').textContent.indexOf('In principio') >= 0);
  // capítulo 15 agora tem áudio
  w.joaoSel = 15; w.render();
  assert.ok(w.document.getElementById('joaoplayBtn'), 'cap 15 agora deveria ter botão de áudio');
  // cards de entrada na aba Liturgia: Evangelho, Atos e Oração de São Bento (o Ordinário virou aba própria)
  w.S.view = 'liturgia'; w.joaoSel = null; w.render();
  const boxes = [...w.document.querySelectorAll('.joaobox')].map(b => b.textContent);
  assert.strictEqual(boxes.length, 3);
  assert.ok(boxes.some(t => t.indexOf('São João, em latim') >= 0), 'falta o card do Evangelho');
  assert.ok(boxes.some(t => t.indexOf('Atos dos Apóstolos, em latim') >= 0), 'falta o card de Atos');
  assert.ok(boxes.some(t => t.indexOf('Oração de São Bento') >= 0), 'falta o card de São Bento');
  // o Ordinário é acessível pela aba Missa na navbar
  assert.ok(w.navBar().indexOf('Ordinário da Missa') >= 0, 'falta a aba Missa');
});

test('Atos dos Apóstolos: 28 capítulos em latim, todos com áudio, e leitor', () => {
  const w = freshWindow();
  assert.strictEqual(w.ATOS.length, 28);
  w.ATOS.forEach((ch, i) => {
    assert.strictEqual(ch.n, i + 1, 'capítulo numerado errado');
    assert.ok(Array.isArray(ch.v) && ch.v.length >= 1, 'capítulo sem versículos: ' + ch.n);
    assert.strictEqual(ch.a, 1, 'cap ' + ch.n + ' deveria ter áudio');
  });
  assert.ok(w.ATOS[0].v[0][1].indexOf('Primum quidem sermonem') === 0, 'Atos 1,1 errado');
  assert.strictEqual(w.atosChap(99), null);
  // leitor: lista e capítulo
  w.S.view = 'atos'; w.atosSel = null; w.render();
  assert.strictEqual(w.document.querySelectorAll('.joaocap').length, 28);
  w.atosSel = 2; w.render();
  assert.strictEqual(w.document.querySelector('.litname').textContent, 'Caput 2');
  assert.ok(w.document.querySelector('.litref').textContent.indexOf('Actus Apostolorum') >= 0);
  assert.ok(w.document.getElementById('atosplayBtn'), 'cap 2 deveria ter botão de áudio');
});

test('stepStd: essencial x opcional no terço padrão', () => {
  const w = freshWindow();
  w.S.devo = null; w.S.mode = 'terco'; w.S.set = 'gozosos'; w.STEPS = w.build();
  const by = k => w.STEPS.find(s => s.k === k);
  const dezAve = w.STEPS.find(s => s.k === 'ave' && typeof s.dec === 'number');
  assert.strictEqual(w.stepStd(by('pelosinal')), 'core');
  assert.strictEqual(w.stepStd(dezAve), 'core');
  assert.strictEqual(w.stepStd(by('salve')), 'core');
  assert.strictEqual(w.stepStd(by('oferecimento')), 'opc');
  const fatimaDez = w.STEPS.find(s => s.k === 'fatima' && typeof s.dec === 'number');
  assert.strictEqual(w.stepStd(fatimaDez), 'opc');
  // devoções não recebem legenda
  w.S.devo = 'misericordia';
  assert.strictEqual(w.stepStd(by('pelosinal')), null);
});

test('streak conta dias seguidos, recorde e total', () => {
  const w = freshWindow();
  const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  const hoje = new Date(), ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
  w.S.log = [iso(ontem), iso(hoje)];
  const st = w.streakInfo();
  assert.strictEqual(st.total, 2);
  assert.strictEqual(st.cur, 2);
  assert.strictEqual(st.best, 2);
});

test('achievements: primeiro terço destrava com pelo menos uma reza', () => {
  const w = freshWindow();
  const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  w.S.log = [];
  assert.strictEqual(w.achievements().find(a => a.nome === 'Primeiro terço').on, false);
  w.S.log = [iso(new Date())];
  assert.strictEqual(w.achievements().find(a => a.nome === 'Primeiro terço').on, true);
});

test('álbum: miniatura varia por santo (símbolo pela categoria, cor determinística)', () => {
  const w = freshWindow();
  assert.strictEqual(w.saintKind('11-27'), 'maria');
  assert.strictEqual(w.saintKind('12-25'), 'cruz');
  assert.strictEqual(w.saintKind('07-25'), 'chaves');
  assert.strictEqual(w.saintKind('09-29'), 'asas');
  assert.strictEqual(w.saintKind('01-20'), 'palma');
  const keys = Object.keys(w.SANTOS);
  const kinds = new Set(keys.map((k) => w.saintKind(k)));
  assert.ok(kinds.size >= 12, 'esperava variedade de símbolos, veio ' + kinds.size);
  kinds.forEach((k) => assert.ok(w.SAINT_SYM[k], 'símbolo sem desenho: ' + k));
  assert.ok(new Set(keys.map((k) => w.saintColor(k, w.saintKind(k)))).size >= 6);
  assert.strictEqual(w.saintThumb('06-13'), w.saintThumb('06-13'));
  assert.notStrictEqual(w.saintThumb('06-13'), w.saintThumb('12-25'));
});

test('latim: texto em latim sem acentos de tonicidade e respelling com et aberto', () => {
  const w = freshWindow();
  const acento = /[áéíóúÁÉÍÓÚǽ]/;
  for (const [k, p] of Object.entries(w.PRAYERS)) assert.ok(!acento.test(p.la), 'PRAYERS.' + k);
  for (const [sk, set] of Object.entries(w.SETS)) {
    set.items.forEach((m, d) => {
      for (const f of ['la', 'medLa', 'frutoLa']) assert.ok(!acento.test(m[f] || ''), sk + d + f);
    });
  }
  for (const [k, l] of Object.entries(w.LEARN)) {
    l.phrases.forEach((f, i) => {
      assert.ok(!acento.test(f.la), 'LEARN.' + k + i);
      assert.ok(!/(?<![\p{L}])et(?![\p{L}])/iu.test(f.ph), 'ph et aberto ' + k + i);
    });
  }
});

test('retroativo: toggleTerco e toggleMissa marcam e desmarcam qualquer dia', () => {
  const w = freshWindow();
  w.S.log = []; w.S.missas = [];
  w.toggleTerco('2024-01-15');
  assert.ok(w.S.log.includes('2024-01-15'));
  w.toggleTerco('2024-01-15');
  assert.ok(!w.S.log.includes('2024-01-15'), 'segundo toque desmarca');
  w.toggleMissa('2024-02-20');
  assert.ok(w.S.missas.includes('2024-02-20'));
  w.toggleMissa('2024-02-20');
  assert.ok(!w.S.missas.includes('2024-02-20'));
});

test('álbum: botão Tenho filtra só os santos colecionados; santo de hoje em destaque', () => {
  const w = freshWindow();
  const hoje = w.santoKey();
  assert.ok(w.SANTOS[hoje], 'todo dia tem santo');
  const umTenho = Object.keys(w.SANTOS)[10];
  w.S.santos = {}; w.S.santos[umTenho] = true;
  w.ALBF = 'tenho';
  w.albumView();
  const cards = w.document.querySelectorAll('.agrid .scard');
  assert.strictEqual(cards.length, 1, 'modo Tenho mostra só os colecionados');
  assert.ok(w.document.querySelector('.santofeat'), 'tem card de destaque do santo de hoje');
  w.ALBF = 'todos';
  w.albumView();
  assert.ok(w.document.querySelectorAll('.agrid .scard').length > 50, 'modo Todos mostra o álbum inteiro');
});

test('mistério: home sugere o do dia e permite trocar (chip marcado + hint)', () => {
  const w = freshWindow();
  // seletor presente com os 4 mistérios
  w.S.view = 'home'; w.render();
  const chips = [...w.document.querySelectorAll('.chips .chip')].map(c => c.dataset.set);
  assert.deepStrictEqual(new Set(chips), new Set(['gozosos', 'luminosos', 'dolorosos', 'gloriosos']));
  // o do dia vem marcado e com selo "hoje"
  const hojeChip = w.document.querySelector('.chips .chip[data-set="' + w.todaySet + '"]');
  assert.strictEqual(hojeChip.getAttribute('aria-pressed'), 'true');
  assert.ok(/hoje/.test(hojeChip.textContent));
  // trocar para outro mistério: marca o novo e muda o hint
  const outro = ['gozosos', 'luminosos', 'dolorosos', 'gloriosos'].find(k => k !== w.todaySet);
  w.S.set = outro; w.render();
  assert.strictEqual(w.document.querySelector('.chips .chip[data-set="' + outro + '"]').getAttribute('aria-pressed'), 'true');
  assert.ok(/voltar ao do dia/i.test(w.document.querySelector('.scroll').innerHTML));
});

test('fonte: escala aplica --fs e persiste', () => {
  const w = freshWindow();
  w.S.fontScale = 1.3; w.save(); w.render();
  assert.strictEqual(w.document.documentElement.style.getPropertyValue('--fs'), '1.3');
  const salvo = JSON.parse(w.localStorage.getItem('terco-do-dia-v1'));
  assert.strictEqual(salvo.fontScale, 1.3);
});

test('intenção do dia: salva e aparece no chip da reza', () => {
  const w = freshWindow();
  w.setIntToday('pela saúde da minha mãe'); w.save();
  assert.strictEqual(w.intToday(), 'pela saúde da minha mãe');
  w.start();
  assert.ok(/pela saúde da minha mãe/.test(w.document.querySelector('.prayscroll').innerHTML));
  const salvo = JSON.parse(w.localStorage.getItem('terco-do-dia-v1'));
  assert.ok(salvo.intentions && Object.values(salvo.intentions).includes('pela saúde da minha mãe'));
});

test('orações finais: toggles acrescentam passos ao fim do terço', () => {
  const w = freshWindow();
  w.S.finals.patricio = false;
  const base = w.build().length;
  w.S.finals.patricio = true;
  const comFinais = w.build();
  // São Patrício: 1 no final
  assert.strictEqual(comFinais.length, base + 1);
  assert.ok(comFinais.some(s => s.k === 'saopatricio'));
});

test('orações finais: ladainha e São Miguel foram removidas do terço', () => {
  const w = freshWindow();
  w.S.finals.ladainha = true; w.S.finals.miguel = true;
  const st = w.build();
  assert.ok(!st.some(s => s.k === 'ladainha'));
  assert.ok(!st.some(s => s.k === 'saomiguel'));
});

test('modo família: destaca a resposta da Ave Maria', () => {
  const w = freshWindow();
  w.S.family = true; w.S.lang = 'pt';
  const html = w.prayerBlock({ k: 'ave' }, w.PRAYERS.ave);
  assert.ok(/<span class="resp">Santa Maria,/.test(html));
  // fora do modo família, sem destaque
  w.S.family = false;
  assert.ok(!/resp/.test(w.prayerBlock({ k: 'ave' }, w.PRAYERS.ave)));
});

test('devoção Divina Misericórdia: estrutura com 5 dezenas e conclusão', () => {
  const w = freshWindow();
  const st = w.buildDevo('misericordia');
  assert.strictEqual(st.filter(s => s.k === 'dmEternal').length, 5);
  const pass = st.filter(s => s.k === 'dmPassion');
  assert.strictEqual(pass.length, 5);
  assert.ok(pass.every(s => s.count === 10));
  assert.ok(st.some(s => s.k === 'dmHoly' && s.count === 3));
});

test('exame: áudio sempre na voz brasileira (audio/m), inclusive no modo latim', () => {
  const w = freshWindow();
  const st = w.buildDevo('exame');
  st.forEach(s => {
    w.S.lang = 'pt';
    assert.strictEqual(w.clipUrl(s.k), 'audio/m/' + s.k + '.mp3');
    w.S.lang = 'la';
    assert.strictEqual(w.clipUrl(s.k), 'audio/m/' + s.k + '.mp3', s.k + ' deve tocar pt mesmo em latim');
  });
});

test('devoções: Misericórdia e São Miguel têm áudio em pt (voz brasileira), inclusive no latim', () => {
  const w = freshWindow();
  const chaves = ['dmEternal','dmPassion','dmHoly','dmClose','smOpening','smClose',
    'smSalut-0','smSalut-1','smSalut-2','smSalut-3','smSalut-4','smSalut-5','smSalut-6','smSalut-7','smSalut-8'];
  chaves.forEach(k => {
    w.S.lang = 'pt'; assert.strictEqual(w.clipUrl(k), 'audio/m/' + k + '.mp3');
    w.S.lang = 'la'; assert.strictEqual(w.clipUrl(k), 'audio/m/' + k + '.mp3', k + ' deve tocar pt mesmo em latim');
  });
  // cada saudação ao coro tem chave própria (smSalut-0..8)
  const sm = w.buildDevo('saomiguel').filter(s => /^smSalut-/.test(s.k));
  assert.strictEqual(sm.length, 9, 'nove saudações, uma por coro');
  assert.strictEqual(sm.map(s => s.k).join(','), 'smSalut-0,smSalut-1,smSalut-2,smSalut-3,smSalut-4,smSalut-5,smSalut-6,smSalut-7,smSalut-8');
});

test('Coroa de São Miguel: passo de saudação (dec sem mistério) renderiza sem quebrar', () => {
  const w = freshWindow();
  w.startDevo('saomiguel');
  // anda até a 1ª saudação (tem dec numérico e salut, sem st.myst)
  let guard = 0;
  while (!/^smSalut-/.test(w.STEPS[w.S.i].k) && guard++ < 20) w.next();
  assert.ok(/^smSalut-/.test(w.STEPS[w.S.i].k), 'chegou numa saudação');
  assert.doesNotThrow(() => w.render(), 'render não pode quebrar na saudação');
  const body = w.document.querySelector('.prayer').textContent;
  assert.ok(/celeste coro dos Serafins/.test(body), 'mostra o texto da saudação');
});

test('devoções não mostram a animação do terço (barra de dezenas e rosário)', () => {
  const w = freshWindow();
  // terço: tem a barra de dezenas e o rosário
  w.start();
  w.next();
  assert.ok(w.document.querySelectorAll('.prog i').length > 0, 'terço tem a barra de dezenas');
  assert.ok(w.document.querySelector('.ros'), 'terço tem o rosário virtual');
  // devoções: não têm nenhum dos dois
  ['saomiguel','misericordia','exame'].forEach(d => {
    w.startDevo(d);
    w.next();
    assert.strictEqual(w.document.querySelectorAll('.prog i').length, 0, d + ' não tem barra de dezenas');
    assert.strictEqual(w.document.querySelector('.ros'), null, d + ' não tem rosário');
  });
});

test('devoção Exame de Consciência: roteiro de 10 etapas terminando no salmo', () => {
  const w = freshWindow();
  const st = w.buildDevo('exame');
  assert.strictEqual(st.length, 10);
  assert.strictEqual(st[0].k, 'examPresenca');
  const last = st[st.length - 1];
  assert.strictEqual(last.k, 'examSalmo');
  assert.strictEqual(last.phase, 'Final');
  // toda etapa referencia uma oração existente
  assert.ok(st.every(s => w.PRAYERS[s.k] && w.PRAYERS[s.k].pt));
});

test('devoção São Miguel: 9 saudações + 4 Pai Nossos finais', () => {
  const w = freshWindow();
  const st = w.buildDevo('saomiguel');
  assert.strictEqual(st.filter(s => s.salut).length, 9);
  // cada saudação seguida de 1 Pai Nosso + 3 Ave Marias
  assert.strictEqual(st.filter(s => s.k === 'ave' && s.count === 3).length, 9);
  const pais = st.filter(s => s.k === 'pai');
  assert.ok(pais.length >= 13); // 9 das saudações + 4 finais
});

test('devoção não marca mistério como rezado', () => {
  const w = freshWindow();
  w.S.devo = 'misericordia'; w.S.setsDone = {};
  w.recordCompletion();
  assert.deepStrictEqual(w.S.setsDone, {});
  // mas conta como oração do dia
  assert.ok(w.S.log.length >= 1);
});

test('heatmap: historicoView conta terços e missas do ano', () => {
  const w = freshWindow();
  const y = new Date().getFullYear();
  w.S.log = [y + '-03-10', y + '-03-11'];
  w.S.missas = [y + '-03-10'];
  w.S.view = 'historico'; w.render();
  const cells = w.document.querySelectorAll('.hmcell');
  assert.ok(cells.length >= 365);
  assert.strictEqual(w.document.querySelectorAll('.hmcell.t').length, 1); // só terço
  assert.strictEqual(w.document.querySelectorAll('.hmcell.tm').length, 1); // terço+missa
});

test('detalhe do santo: abre folha com bio e fecha', () => {
  const w = freshWindow();
  w.S.view = 'album'; w.render();
  w.SHEET = '12-25'; w.renderSheet();
  const sheet = w.document.getElementById('saintSheet');
  assert.ok(sheet);
  assert.ok(/Natal|Natividade/.test(sheet.textContent));
  w.SHEET = null; w.renderSheet();
  assert.ok(!w.document.getElementById('saintSheet'));
});

test('liturgia: sucesso mostra referências do dia e cacheia (não refaz fetch)', async () => {
  const w = freshWindow();
  let calls = 0;
  w.fetch = () => { calls++; return Promise.resolve({ ok: true, json: () => Promise.resolve({
    liturgia: '2º Domingo do Advento', cor: 'Roxo',
    leituras: {
      primeiraLeitura: [{ referencia: 'Is 11,1-10', titulo: 'Leitura do Livro de Isaías', texto: 'Naquele dia...' }],
      salmo: [{ referencia: 'Sl 71', refrao: 'Florescerá a justiça' }],
      segundaLeitura: [],
      evangelho: [{ referencia: 'Mt 3,1-12', titulo: 'Proclamação do Evangelho', texto: 'Naqueles dias, apareceu João Batista...' }]
    }
  }) }); };
  w.ensureLiturgia();
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(typeof w.litToday, 'object');
  const html = w.litBlockHTML();
  assert.ok(/Is 11,1-10/.test(html));
  assert.ok(/Mt 3,1-12/.test(html));
  assert.ok(/Ler as leituras de hoje/i.test(html), 'tem botão para abrir o modal (há texto)');
  // modal mostra o texto completo
  w.litSheet = true; w.renderLitSheet();
  const sheet = w.document.getElementById('litSheet');
  assert.ok(sheet, 'modal abre');
  assert.ok(/João Batista/.test(sheet.textContent), 'mostra o texto da leitura');
  w.litSheet = false; w.renderLitSheet();
  assert.ok(!w.document.getElementById('litSheet'), 'modal fecha');
  w.litToday = undefined; // força nova verificação: deve usar cache
  w.ensureLiturgia();
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(calls, 1, 'usou o cache do dia, não refez o fetch');
});

test('liturgia: circuit breaker abre após 3 falhas e cai no fallback fixo', async () => {
  const w = freshWindow();
  let calls = 0;
  w.fetch = () => { calls++; return Promise.reject(new Error('down')); };
  for (let i = 0; i < 3; i++) { w.litToday = undefined; w.ensureLiturgia(); await new Promise(r => setTimeout(r, 10)); }
  assert.strictEqual(calls, 3);
  assert.strictEqual(w.litToday, 'fail');
  assert.ok(w.litBreakerOpen(), 'breaker deve estar aberto');
  w.litToday = undefined;
  w.ensureLiturgia();
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(calls, 3, 'com o breaker aberto não bate de novo');
  const html = w.litBlockHTML();
  assert.ok(/fixas|indisponíveis|não deu/i.test(html), 'mostra aviso de fallback');
  assert.ok(/abrir no site/i.test(html), 'mantém o link mesmo no fallback');
});

test('título bilíngue: latim e português não ficam colados (span .la em bloco)', () => {
  const w = freshWindow();
  w.S.lang = 'both'; w.S.set = 'gozosos'; w.S.view = 'home'; w.render();
  const h1 = w.document.querySelector('.dayhead h1');
  assert.ok(h1, 'tem título');
  const span = h1.querySelector('.la');
  assert.ok(span, 'parte em português fica em span .la separado');
  // o texto latino não encosta direto no português no HTML
  assert.ok(/Gaudii<span/.test(h1.innerHTML.replace(/\s+class="[^"]*"/,'')) || h1.querySelector('.la'));
});


test('cache de liturgia: versão antiga (sem ver) é ignorada e rebusca', async () => {
  const w = freshWindow();
  // simula cache do #53 (sem campo ver, sem texto) — formato antigo
  const iso = w.dayISO(new Date());
  w.localStorage.setItem('terco-lit-dia', JSON.stringify({ iso, v: { liturgia:'X', primeira:{ref:'Is 1',tit:'t'}, salmo:null, segunda:null, evangelho:null } }));
  let calls = 0;
  w.fetch = () => { calls++; return Promise.resolve({ ok:true, json:()=>Promise.resolve({
    liturgia:'Hoje', leituras:{ primeiraLeitura:[{referencia:'Is 2',titulo:'t',texto:'texto novo'}], salmo:[], segundaLeitura:[], evangelho:[] } }) }); };
  w.ensureLiturgia();
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(calls, 1, 'ignora cache sem versão e rebusca');
  assert.ok(w.litHasTexto(), 'agora tem texto para o modal');
});

test('mistério: trocar o set pede scroll ao topo (RSCROLL)', () => {
  const w = freshWindow();
  w.S.view='home'; w.render();
  // simula o handler do chip
  w.S.set = w.S.set==='gozosos' ? 'dolorosos' : 'gozosos';
  w.RSCROLL = 0; w.render();
  assert.strictEqual(w.RSCROLL, null, 'RSCROLL é consumido no render');
});

test('conquistas: semana completa dos 4 mistérios em 7 dias', () => {
  const w = freshWindow();
  const iso = d => w.dayISO(d);
  const t = new Date();
  const days = [0,1,2,3].map(n => { const d = new Date(t); d.setDate(t.getDate()-n); return iso(d); });
  w.S.setDays = {}; w.S.setDays[days[0]]='gozosos'; w.S.setDays[days[1]]='luminosos'; w.S.setDays[days[2]]='dolorosos'; w.S.setDays[days[3]]='gloriosos';
  assert.strictEqual(w.weekSets(), 4);
  const ach = w.achievements().find(a => a.nome === 'Semana completa');
  assert.ok(ach && ach.on, 'conquista semana completa destravada');
});

test('conquistas: rosário completo conta como semana completa (all)', () => {
  const w = freshWindow();
  w.S.setDays = {}; w.S.setDays[w.dayISO(new Date())] = 'all';
  assert.strictEqual(w.weekSets(), 4);
});

test('conquistas: metas de missa (primeira, quatro, fiel por semanas)', () => {
  const w = freshWindow();
  w.S.missas = ['2026-11-01','2026-11-08','2026-11-15','2026-11-22'];
  const ach = w.achievements();
  assert.ok(ach.find(a => a.nome==='Primeira missa').on);
  assert.ok(ach.find(a => a.nome==='Quatro missas').on);
  assert.ok(ach.find(a => a.nome==='Fiel à missa').on, '4 semanas distintas');
});

test('recordCompletion registra o mistério do dia em setDays', () => {
  const w = freshWindow();
  w.S.mode='terco'; w.S.set='luminosos'; w.S.devo=null;
  w.recordCompletion();
  assert.strictEqual(w.S.setDays[w.dayISO(new Date())], 'luminosos');
});

test('ouvir leitura: litSpeakSection envia o texto do evangelho pra fala', () => {
  const w = freshWindow();
  w.litToday = { evangelho:{ ref:'Mt 1', tit:'t', texto:'No princípio era o Verbo 3 e o Verbo estava' } };
  w.litSheet = true;
  w.litSpeakSection('evangelho');
  assert.ok(w.__spoken.some(t => /No princípio era o Verbo/.test(t)), 'falou o texto do evangelho');
  assert.ok(!w.__spoken.some(t => /\d/.test(t)), 'tirou os números de versículo');
  // sem texto, não fala
  const n = w.__spoken.length;
  w.litToday = { evangelho:{ ref:'Mt 1', tit:'t', texto:'' } };
  w.litSpeakSection('evangelho');
  assert.strictEqual(w.__spoken.length, n, 'não fala sem texto');
});

test('tema de cor: tint fixo sobrepõe a cor do mistério', () => {
  const w = freshWindow();
  w.S.view='home'; w.S.tint='azul'; w.render();
  const acc = w.document.documentElement.style.getPropertyValue('--accent').trim();
  assert.strictEqual(acc, w.TINTS.azul);
  // auto volta a seguir o mistério (não é a cor fixa)
  w.S.tint='auto'; w.render();
  assert.notStrictEqual(w.document.documentElement.style.getPropertyValue('--accent').trim(), w.TINTS.azul);
});

test('tema de cor: persiste e tem swatch marcado', () => {
  const w = freshWindow();
  w.S.tint='esmeralda'; w.save();
  assert.strictEqual(JSON.parse(w.localStorage.getItem('terco-do-dia-v1')).tint, 'esmeralda');
  w.S.view='settings'; w.render();
  const sw = w.document.querySelector('.tintsw[data-tint="esmeralda"]');
  assert.ok(sw && sw.getAttribute('aria-pressed')==='true');
});

test('terço virtual: gradientes das contas são definidos no SVG', () => {
  const w = freshWindow();
  w.buildRosary();
  ['bgNorm','bgDone','bgCur'].forEach(id => assert.ok(w.ROSVG.querySelector('#'+id), 'tem gradiente '+id));
});

test('ajustes no topo: engrenagem no relógio abre ajustes; sem aba na navbar', () => {
  const w = freshWindow();
  w.S.view='home'; w.render();
  assert.ok(w.document.querySelector('.clkgear[data-act="go-settings"]'), 'engrenagem no topo');
  const labels = [...w.document.querySelectorAll('.navitem')].map(n=>n.getAttribute('aria-label'));
  assert.ok(!labels.some(l=>/Ajustes/.test(l)), 'Ajustes não é mais aba');
  assert.strictEqual(w.document.querySelectorAll('.navitem').length, 6);
  assert.ok(!labels.some(l=>/Devoções/.test(l)), 'Devoções oculta por padrão');
  assert.ok(labels.some(l=>/Liturgia|Bíblia/.test(l)), 'Liturgia é aba');
});

test('santo API: sucesso mostra foto + extrato e cacheia', async () => {
  const w = freshWindow();
  const k = Object.keys(w.SANTOS)[0];
  let calls=0;
  w.fetch = () => { calls++; return Promise.resolve({ ok:true, json:()=>Promise.resolve({
    query:{ pages:{ '42':{ pageid:42, extract:'Foi um bispo e mártir.', thumbnail:{source:'https://x/img.jpg'} } } } }) }); };
  w.SHEET=k; w.ensureSaint(k);
  await new Promise(r=>setTimeout(r,10));
  assert.strictEqual(typeof w.saintData[k],'object');
  assert.strictEqual(w.saintData[k].extract,'Foi um bispo e mártir.');
  w.renderSheet();
  const sheet=w.document.getElementById('saintSheet');
  assert.ok(/bispo e mártir/.test(sheet.textContent));
  assert.ok(sheet.querySelector('.sphoto img'),'tem foto');
  assert.ok(/Wikipédia/.test(sheet.textContent),'cita a fonte');
  // cache: nova instância não refaz fetch
  delete w.saintData[k];
  w.ensureSaint(k);
  await new Promise(r=>setTimeout(r,10));
  assert.strictEqual(calls,1,'usou cache');
});

test('santo API: circuit breaker abre após 3 falhas e cai no texto curado', async () => {
  const w = freshWindow();
  const ks = Object.keys(w.SANTOS).slice(0,4);
  let calls=0;
  w.fetch = () => { calls++; return Promise.reject(new Error('x')); };
  for(let i=0;i<3;i++){ w.ensureSaint(ks[i]); await new Promise(r=>setTimeout(r,10)); }
  assert.strictEqual(calls,3);
  assert.ok(w.saintBreakerOpen(),'breaker aberto');
  w.ensureSaint(ks[3]);
  await new Promise(r=>setTimeout(r,10));
  assert.strictEqual(calls,3,'breaker evita nova chamada');
  // modal ainda mostra o texto curado (fallback)
  w.SHEET=ks[3]; w.saintData[ks[3]]='fail'; w.renderSheet();
  assert.ok(w.document.getElementById('saintSheet'),'modal abre com fallback');
});

test('celebração: nova conquista entra em PENDING_ACH e não repete', () => {
  const w = freshWindow();
  w.S.log=[]; w.S.missas=[]; w.S.setDays={}; w.S.achSeen=[];
  w.recordCompletion();
  assert.ok(w.PENDING_ACH.includes('Primeiro terço'), 'desbloqueou Primeiro terço');
  w.recordCompletion();
  assert.ok(!w.PENDING_ACH.includes('Primeiro terço'), 'não repete o já visto');
});

test('celebração: tela de conclusão mostra banner e confete', () => {
  const w = freshWindow();
  w.RM = false;
  w.PENDING_ACH = ['Uma semana'];
  w.done();
  assert.ok(/achbanner/.test(w.document.body.innerHTML), 'banner de conquista');
  assert.ok(w.document.getElementById('confetti'), 'confete criado');
  assert.strictEqual(w.PENDING_ACH.length, 0, 'PENDING limpo após mostrar');
});

test('álbum vazio: estado acolhedor quando Tenho tem 0', () => {
  const w = freshWindow();
  w.S.santos={}; w.ALBF='tenho'; w.S.view='album'; w.render();
  assert.ok(w.document.querySelector('.empty'), 'mostra estado vazio');
});

test('missal: skeleton enquanto carrega', () => {
  const w = freshWindow();
  w.litToday='loading';
  assert.ok(/sk skline/.test(w.litBlockHTML()), 'mostra skeleton');
});

test('cada um dos 20 mistérios tem a sua própria arte (motif único e existente)', () => {
  const w = freshWindow();
  const motifs = [];
  Object.keys(w.SETS).forEach(sk => w.SETS[sk].items.forEach(m => {
    assert.ok(m.motif && w.MOTIFS[m.motif], sk + ' tem arte para "' + m.pt + '"');
    motifs.push(m.motif);
  }));
  assert.strictEqual(motifs.length, 20, 'são 20 mistérios');
  assert.strictEqual(new Set(motifs).size, 20, 'as 20 artes são distintas');
});

test('rito do terço: tradicional sem Luminosos (3), atual com Luminosos (4)', () => {
  const w = freshWindow();
  w.S.rite = 'atual';
  assert.strictEqual(w.activeSets().length, 4);
  assert.strictEqual(w.byDayArr()[4], 'luminosos', 'quinta é Luminosos no atual');
  w.S.rite = 'tradicional';
  assert.strictEqual(w.activeSets().length, 3);
  assert.ok(w.activeSets().indexOf('luminosos') < 0, 'tradicional não tem Luminosos');
  assert.strictEqual(w.byDayArr()[4], 'gozosos', 'quinta volta p/ Gozosos no tradicional');
  w.S.mode = 'rosario';
  assert.strictEqual(w.setsForRun().length, 3, 'rosário tradicional tem 3 grupos');
});

test('Rito da Comunhão: toggle adiciona 4 passos em pt; invocações ganham a 4ª', () => {
  const w = freshWindow();
  w.S.finals.comunhao = true; w.S.set = 'gozosos';
  const st = w.build();
  const com = st.filter(s => /^com(Pai|Paz|Cordeiro|Digno)$/.test(s.k)).map(s => s.k).join(',');
  assert.strictEqual(com, 'comPai,comPaz,comCordeiro,comDigno');
  ['comPai','comPaz','comCordeiro','comDigno'].forEach(k => {
    w.S.lang = 'la'; assert.strictEqual(w.clipUrl(k), 'audio/la/' + k + '.mp3', k + ' toca latim no modo latim');
  });
  assert.ok(/manso e humilde de coração/.test(w.PRAYERS.invocacoes.pt), 'invocações pt têm Ó Jesus manso');
  assert.ok(/Cor Iesu/.test(w.PRAYERS.invocacoes.la), 'invocações la têm Cor Iesu');
});

test('Kit Invocações: distribui as invocações uma por dezena, após o Ó meu Jesus', () => {
  const w = freshWindow();
  const kit = w.JAC_KITS.filter(k => k.id === 'invoc')[0];
  w.S.jacs = kit.ids.slice(); w.S.set = 'gozosos';
  const seq = w.build();
  const perDec = {};
  seq.forEach(s => { if (typeof s.dec === 'number' && s.k.indexOf('jac') === 0) perDec[s.dec] = s.k; });
  assert.strictEqual(perDec[0], 'jacMariaConceb');
  assert.strictEqual(perDec[1], 'jacJoseCast');
  assert.strictEqual(perDec[2], 'jacMiguelArc');
  assert.strictEqual(perDec[3], 'jacJesusManso');
  // cada jaculatória vem logo após o Ó meu Jesus (fatima)
  const ks = seq.map(s => s.k);
  ks.forEach((k, i) => { if (k.indexOf('jac') === 0 && typeof seq[i].dec === 'number') assert.strictEqual(ks[i - 1], 'fatima'); });
});

test('Trindade (Anjo de Fátima) e purgatório longo: toggles opcionais no lugar certo', () => {
  const w = freshWindow();
  w.S.finals.trindade = true; w.S.finals.purgLonga = true; w.S.set = 'gozosos';
  const ks = w.build().map(s => s.k);
  const iT = ks.indexOf('trindade'), iP = ks.indexOf('purgLonga');
  assert.ok(iT >= 0 && ks[iT - 1] === 'anjo', 'Trindade depois da oração do Anjo');
  assert.ok(iP >= 0 && ks[iP - 1] === 'trindade', 'purgatório longo logo após a Trindade (Requiem curta escondida)');
  // com a longa ligada, a Requiem curta não aparece (evita repetição)
  assert.ok(!ks.includes('defuntos'), 'Requiem curta escondida com a longa ligada');
  // Trindade e purgatório longo agora bilíngues (latim no modo latim)
  w.S.lang = 'la';
  assert.strictEqual(w.clipUrl('trindade'), 'audio/la/trindade.mp3');
  assert.strictEqual(w.clipUrl('purgLonga'), 'audio/la/purgLonga.mp3');
});

test('Jaculatórias: entram uma por dezena na ordem da lista, após o Ó meu Jesus', () => {
  const w = freshWindow();
  w.S.jacs = ['jacConfio','jacSCJ','jacVirgem'];
  w.S.set = 'gozosos'; w.S.rite = 'atual'; w.S.mode = 'terco';
  const seq = w.build();
  const perDec = {};
  seq.forEach(s => { if (typeof s.dec === 'number' && s.k.indexOf('jac') === 0) perDec[s.dec] = s.k; });
  assert.strictEqual(perDec[0], 'jacConfio');
  assert.strictEqual(perDec[1], 'jacSCJ');
  assert.strictEqual(perDec[2], 'jacVirgem');
  assert.strictEqual(perDec[3], undefined);
  const ks = seq.map(s => s.k);
  const iJac = ks.indexOf('jacConfio');
  assert.strictEqual(ks[iJac - 1], 'fatima', 'jaculatória logo após o Ó meu Jesus');
});

test('Purgatório: oração longa ligada esconde a Requiem curta (sem repetir)', () => {
  const w = freshWindow();
  w.S.set = 'gozosos';
  w.S.finals.purgLonga = true;
  let seq = w.build();
  assert.ok(!seq.some(s => s.k === 'defuntos'), 'Requiem curta ausente com a longa ligada');
  assert.ok(seq.some(s => s.k === 'purgLonga'), 'oração longa presente');
  w.S.finals.purgLonga = false;
  seq = w.build();
  assert.ok(seq.some(s => s.k === 'defuntos'), 'Requiem curta volta quando a longa está desligada');
});

test('Kits de jaculatórias: aplicam 5 jaculatórias, uma por dezena, e todos os ids existem', () => {
  const w = freshWindow();
  assert.ok(w.JAC_KITS.length >= 4, 'tem kits');
  w.JAC_KITS.forEach(kit => {
    assert.strictEqual(kit.ids.length, 5, 'kit ' + kit.id + ' tem 5 jaculatórias');
    kit.ids.forEach(id => assert.ok(w.PRAYERS[id], 'id ' + id + ' existe'));
  });
  const kit = w.JAC_KITS.filter(k => k.id === 'maria')[0];
  w.S.jacs = kit.ids.slice(); w.S.set = 'gozosos'; w.S.rite = 'atual'; w.S.mode = 'terco';
  const seq = w.build();
  const perDec = {};
  seq.forEach(s => { if (typeof s.dec === 'number' && s.k.indexOf('jac') === 0) perDec[s.dec] = s.k; });
  [0,1,2,3,4].forEach(d => assert.strictEqual(perDec[d], kit.ids[d], 'dezena ' + d));
  assert.ok(w.jacSameSel(w.S.jacs, kit.ids), 'kit detectado como ativo');
});

test('Comunhão espiritual (enxuta): só Cordeiro + não sou digno, exclusiva com o Rito completo', () => {
  const w = freshWindow();
  w.S.set = 'gozosos';
  w.S.finals.comunhaoEnxuta = true;
  let ks = w.build().map(s => s.k);
  assert.ok(ks.includes('comCordeiro') && ks.includes('comDigno'), 'tem Cordeiro e não sou digno');
  assert.ok(!ks.includes('comPai') && !ks.includes('comPaz'), 'sem Pai Nosso nem Rito da Paz');
  // ligar o Rito completo não duplica os trechos
  w.S.finals.comunhao = true;
  ks = w.build().map(s => s.k);
  assert.ok(ks.includes('comPai'), 'Rito completo entra');
  assert.strictEqual(ks.filter(k => k === 'comCordeiro').length, 1, 'sem duplicar Cordeiro');
});
