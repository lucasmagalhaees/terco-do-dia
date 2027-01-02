'use strict';
const { test, expect } = require('@playwright/test');
const path = require('path');
const url = 'file://' + path.join(__dirname, '..', '..', 'index.html');

// Antes de qualquer script da página: fala instantânea e localStorage limpo.
// speechSynthesis do Chrome é somente-leitura: não dá pra substituir o objeto,
// então sobrescrevemos os métodos dele e deixamos a fala instantânea.
const stub = () => {
  try { localStorage.clear(); } catch (e) {}
  window.__spoken = [];
  // Em headless não há áudio real: força o play() a falhar para cair no
  // fallback de narração (TTS), que é o caminho exercido por este teste.
  try { window.HTMLMediaElement.prototype.play = function () { return Promise.reject(new DOMException('blocked')); }; } catch (e) {}
  const ss = window.speechSynthesis;
  ss.getVoices = () => [{ name: 'Luca', lang: 'it-IT' }, { name: 'Alice', lang: 'it-IT' }];
  ss.cancel = () => {};
  ss.speak = (u) => { window.__spoken.push(u.text); setTimeout(() => { u.onstart && u.onstart(); u.onend && u.onend(); }, 3); };
};

test.beforeEach(async ({ page }) => { await page.addInitScript(stub); });

test('começa o terço e mostra 5 dezenas na barra de progresso', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  await expect(page.locator('.prog i')).toHaveCount(5);
  await expect(page.locator('.prayer').first()).toContainText('Em nome do Pai');
});

test('avança pelas preces com o botão', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  const before = await page.evaluate(() => window.S.i);
  await page.getByRole('button', { name: 'Próxima oração' }).click();
  const after = await page.evaluate(() => window.S.i);
  expect(after).toBe(before + 1);
});

test('reiniciar do começo volta ao Sinal da Cruz', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  for (let n = 0; n < 4; n++) await page.getByRole('button', { name: /Próxima oração|rezad/ }).first().click();
  expect(await page.evaluate(() => window.S.i)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Reiniciar do começo' }).click();
  expect(await page.evaluate(() => window.S.i)).toBe(0);
  await expect(page.locator('.prayer').first()).toContainText('Em nome do Pai');
});

test('modo Rosário completo monta 20 dezenas e 20 mistérios', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Rosário completo' }).click();
  await expect(page.locator('h1')).toHaveText('Rosário completo');
  const info = await page.evaluate(() => {
    const st = window.build();
    return {
      total: st.length,
      dezenas: st.filter(x => x.k === 'ave' && x.count === 10).length,
      misterios: st.filter(x => x.announce).length
    };
  });
  expect(info).toEqual({ total: 112, dezenas: 20, misterios: 20 }); // +20 jaculatórias (sugestão automática, uma por dezena)
  await page.getByRole('button', { name: 'Começar o rosário' }).click();
  // pula as preces de abertura até o primeiro mistério e confere o rótulo do conjunto
  await page.evaluate(() => { window.S.i = window.STEPS.findIndex(s => s.announce); window.render(); });
  await expect(page.locator('.where .eyebrow')).toContainText('Gozosos');
});

test('modo Ouvir avança sozinho ao terminar a prece', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  const start = await page.evaluate(() => window.S.i);
  await page.getByRole('button', { name: 'Ouvir' }).click();
  await expect.poll(() => page.evaluate(() => window.S.i), { timeout: 8000 }).toBeGreaterThan(start + 1);
  const falou = await page.evaluate(() => window.__spoken.length);
  expect(falou).toBeGreaterThan(0);
});

test('reza: escolhe velocidade da voz e ritmo do automático no tunebox', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  await page.getByRole('button', { name: 'Ajustar velocidades' }).click();
  await page.locator('#tunebox [data-vrate="1.2"]').click();
  await page.locator('#tunebox [data-pace="1.6"]').click();
  expect(await page.evaluate(() => [window.S.vrate, window.S.pace])).toEqual([1.2, 1.6]);
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('terco-do-dia-v1')));
  expect([salvo.vrate, salvo.pace]).toEqual([1.2, 1.6]);
  await expect(page.locator('#tunebox [data-vrate="1.2"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#tunebox [data-pace="1.6"]')).toHaveAttribute('aria-pressed', 'true');
});

test('ajustes: velocidade e ritmo não aparecem mais aqui (sem redundância com o tunebox)', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByRole('group', { name: 'Velocidade da voz' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Ritmo do automático' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Idioma' })).toHaveCount(1);
});

test('reza: player enxuto, ajustes recolhidos e separados (voz × ritmo)', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  await expect(page.locator('.player .modeseg button')).toHaveCount(3);
  await expect(page.locator('.player .pbtn.tune')).toHaveCount(1);
  await expect(page.locator('#tunebox')).toBeHidden();
  await page.getByRole('button', { name: 'Ajustar velocidades' }).click();
  await expect(page.locator('#tunebox')).toBeVisible();
  const i0 = await page.evaluate(() => window.S.i);
  await page.locator('#tunebox [data-vrate="1.5"]').click();
  await page.locator('#tunebox [data-pace="0.9"]').click();
  expect(await page.evaluate(() => [window.S.vrate, window.S.pace, window.S.i])).toEqual([1.5, 0.9, i0]);
  await expect(page.locator('#tunebox [data-vrate="1.5"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#tunebox')).toBeVisible();
  // sem scroll horizontal no iPhone
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('modo de reza é exclusivo: Manual / Automático / Ouvir', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  await page.locator('.player [data-pmode="auto"]').click();
  expect(await page.evaluate(() => [window.S.say, window.S.auto])).toEqual([false, true]);
  await page.locator('.player [data-pmode="manual"]').click();
  expect(await page.evaluate(() => [window.S.say, window.S.auto])).toEqual([false, false]);
  await page.locator('.player [data-pmode="listen"]').click();
  expect(await page.evaluate(() => [window.S.say, window.S.auto])).toEqual([true, true]);
});

test('valores antigos de velocidade continuam válidos e marcam o preset mais próximo', async ({ page }) => {
  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('terco-do-dia-v1', JSON.stringify({ vrate: 1.1, pace: 1.8 })));
  await page.evaluate(() => { window.load(); window.render(); });
  expect(await page.evaluate(() => [window.S.vrate, window.S.pace])).toEqual([1.1, 1.8]);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  await page.getByRole('button', { name: 'Ajustar velocidades' }).click();
  await expect(page.locator('#tunebox [data-vrate][aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('#tunebox [data-pace][aria-pressed="true"]')).toHaveCount(1);
});

test('missas: abre calendário, marca missa de hoje, calcula dia litúrgico e streak', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Calendário de terços e missas"]').click();
  await expect(page.locator('.calgrid')).toBeVisible();
  await expect(page.locator('.litbar')).toBeVisible();
  // marca missa de hoje
  await page.getByRole('button', { name: 'Marcar missa de hoje' }).click();
  const hoje = await page.evaluate(() => window.dayISO(new Date()));
  expect(await page.evaluate(() => window.S.missas)).toContain(hoje);
  // streak de missa >= 1 semana
  expect(await page.evaluate(() => window.missaStreakWeeks())).toBeGreaterThanOrEqual(1);
  // dia litúrgico tem rótulo e cor
  const lit = await page.evaluate(() => window.litInfo(new Date()));
  expect(typeof lit.label).toBe('string');
  expect(lit.label.length).toBeGreaterThan(3);
  expect(lit.color).toMatch(/^#/);
  // páscoa 2025 = 20/04 (validação do cômputo)
  const p = await page.evaluate(() => { var d=window.pascoaDate(2025); return [d.getMonth()+1, d.getDate()]; });
  expect(p).toEqual([4, 20]);
  // persistência
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('terco-do-dia-v1')));
  expect(salvo.missas).toContain(hoje);
});

test('latim: voz única (italiana) serve de audio/la/ sem seletor de voz', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('group', { name: 'Idioma' }).getByRole('button', { name: 'Latim' }).click();
  // não há mais seletor de voz do latim
  await expect(page.getByRole('group', { name: 'Voz do latim' })).toHaveCount(0);
  // todos os clipes de latim vêm de audio/la/<id>.mp3
  expect(await page.evaluate(() => window.clipUrl('ave'))).toBe('audio/la/ave.mp3');
  expect(await page.evaluate(() => window.clipUrl('credo'))).toBe('audio/la/credo.mp3');
  expect(await page.evaluate(() => window.clipUrl('myst-gozosos-0'))).toBe('audio/la/myst-gozosos-0.mp3');
  expect(await page.evaluate(() => window.clipUrl('vint-0'))).toBe('audio/la/vint-0.mp3');
});

test('mistério: troca o sugerido e reza o escolhido', async ({ page }) => {
  await page.goto(url);
  const hoje = await page.evaluate(() => window.todaySet);
  const outro = await page.evaluate((h) => ['gozosos','luminosos','dolorosos','gloriosos'].find(k => k !== h), hoje);
  // o seletor aparece logo após a lista de mistérios
  await expect(page.locator('.chips .chip')).toHaveCount(4);
  await page.locator('.chips .chip[data-set="' + outro + '"]').click();
  expect(await page.evaluate(() => window.S.set)).toBe(outro);
  // começa o terço no mistério escolhido
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  expect(await page.evaluate(() => window.S.set)).toBe(outro);
  await expect(page.locator('.player')).toBeVisible();
});

test('ajustes: tamanho do texto maior aplica escala', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.locator('.fontseg button.s3').click();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--fs'))).toBe('1.3');
  // persiste no armazenamento
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('terco-do-dia-v1')));
  expect(salvo.fontScale).toBe(1.3);
});

test('devoções: começa o Terço da Divina Misericórdia', async ({ page }) => {
  await page.goto(url);
  await page.evaluate(() => { S.showDevo = true; render(); });
  await page.locator('.navitem[aria-label="Devoções"]').click();
  await page.getByRole('button', { name: /Divina Misericórdia/ }).click();
  expect(await page.evaluate(() => window.S.devo)).toBe('misericordia');
  await expect(page.locator('.player')).toBeVisible();
  // avança até ver "Pela Sua dolorosa Paixão" (dmPassion)
  const hasPassion = await page.evaluate(() => window.STEPS.some(s => s.k === 'dmPassion'));
  expect(hasPassion).toBe(true);
});

test('santo: toca num santo e abre o detalhe', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Álbum de santos"]').click();
  await page.locator('.santofeat').click();
  await expect(page.locator('#saintSheet')).toBeVisible();
  await page.locator('#saintSheet [data-act="sheet-close"]').click();
  await expect(page.locator('#saintSheet')).toHaveCount(0);
});

test('orações finais: kit Invocações distribui as invocações e São Patrício entra (Ladainha e S. Miguel removidas)', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: /^Invocações:/ }).click();
  await page.getByRole('button', { name: /Oração de São Patrício/ }).click();
  const ks = await page.evaluate(() => { window.STEPS = window.build(); return window.STEPS.map(s => s.k); });
  expect(ks.filter(k => k === 'jacMariaConceb').length).toBe(1);
  expect(ks).toContain('jacJesusManso');
  expect(ks).toContain('saopatricio');
  expect(ks).not.toContain('ladainha');
  expect(ks).not.toContain('saomiguel');
  await expect(page.getByRole('button', { name: /Ladainha de N\. Senhora/ })).toHaveCount(0);
});

test('devoções: começa o Exame de Consciência', async ({ page }) => {
  await page.goto(url);
  await page.evaluate(() => { S.showDevo = true; render(); });
  await page.locator('.navitem[aria-label="Devoções"]').click();
  await page.getByRole('button', { name: /Exame de Consciência/ }).click();
  expect(await page.evaluate(() => window.S.devo)).toBe('exame');
  expect(await page.evaluate(() => window.STEPS.length)).toBe(10);
});

test('navegação: 6 abas por padrão (com Missa), sem Devoções', async ({ page }) => {
  await page.goto(url);
  await expect(page.locator('.navitem')).toHaveCount(6);
  await expect(page.locator('.navitem[aria-label="Ordinário da Missa"]')).toHaveCount(1);
  const labels = await page.locator('.navitem .nlbl').allTextContents();
  expect(labels).toEqual(['Terço', 'Liturgia', 'Missa', 'Santos', 'Calendário', 'Aprender']);
});

test('devoções: aba oculta por padrão, ativável nos ajustes', async ({ page }) => {
  await page.goto(url);
  // por padrão não aparece na barra
  await expect(page.locator('.navitem .nlbl', { hasText: 'Devoções' })).toHaveCount(0);
  // liga nos ajustes (a tela de ajustes não tem navbar; o botão alterna o rótulo)
  await page.evaluate(() => { S.view = 'settings'; render(); });
  await page.locator('[data-act="tg-devo"]').click();
  await expect(page.locator('[data-act="tg-devo"]')).toContainText('sim');
  // volta ao Terço: agora aparece a aba extra (7 no total, com Missa + Devoções)
  await page.evaluate(() => { S.view = 'home'; render(); });
  await expect(page.locator('.navitem')).toHaveCount(7);
  await expect(page.locator('.navitem .nlbl', { hasText: 'Devoções' })).toHaveCount(1);
  // abre a aba e funciona
  await page.locator('.navitem[aria-label="Devoções"]').click();
  await expect(page.locator('.top .eyebrow', { hasText: 'Devoções' })).toBeVisible();
  // desliga de novo -> some e fica salvo no localStorage
  await page.evaluate(() => { S.view = 'settings'; render(); });
  await page.locator('[data-act="tg-devo"]').click();
  await expect(page.locator('[data-act="tg-devo"]')).toContainText('não');
  await page.evaluate(() => { S.view = 'home'; render(); });
  await expect(page.locator('.navitem')).toHaveCount(6);
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).showDevo);
  expect(salvo).toBe(false);
});

test('liturgia: abre a aba, lista 90 passagens e lê uma com áudio', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Passagens da Bíblia em latim"]').click();
  // cards de navegação = total menos os cards da semana atual no box do plano
  const total = await page.locator('.litcard').count();
  const inPlano = await page.locator('.planobox .litcard').count();
  expect(total - inPlano).toBe(90);
  await expect(page.locator('.litgrp', { hasText: 'Parábolas' })).toHaveCount(1);
  await expect(page.locator('.litgrp', { hasText: 'Gênesis: origens e patriarcas' })).toHaveCount(1);
  await expect(page.locator('.litgrp', { hasText: 'Vozes dos profetas' })).toHaveCount(1);
  await expect(page.locator('.litgrp', { hasText: 'Paixão e Ressurreição' })).toHaveCount(1);
  await expect(page.locator('.litgrp', { hasText: 'Atos dos Apóstolos' })).toHaveCount(1);
  await page.locator('.litgrp', { hasText: 'Juízes, reis e profetas' });
  await page.locator('.litcard', { hasText: 'Daniel na cova dos leões' }).click();
  await expect(page.locator('.litname')).toHaveText('Daniel na cova dos leões');
  await expect(page.locator('.litla')).toContainText('leonum');
  await expect(page.locator('#litplayBtn')).toBeVisible();
  // áudio local existe e carrega
  const dur = await page.evaluate(() => new Promise(res => {
    const a = new Audio('audio/lit/daniel.mp3');
    a.addEventListener('loadedmetadata', () => res(a.duration));
    a.addEventListener('error', () => res(-1));
    a.load(); setTimeout(() => res(0), 4000);
  }));
  expect(dur).toBeGreaterThan(5);
});

test('liturgia: lê uma passagem nova do plano (Miserere) com áudio', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Passagens da Bíblia em latim"]').click();
  await page.locator('.litgrp', { hasText: 'Salmos e sabedoria' }).scrollIntoViewIfNeeded();
  await page.locator('.litcard', { hasText: 'Miserere' }).first().click();
  await expect(page.locator('.litla')).toContainText('Miserere mei');
  const dur = await page.evaluate(() => new Promise(res => {
    const a = new Audio('audio/lit/salmo50.mp3');
    a.addEventListener('loadedmetadata', () => res(a.duration));
    a.addEventListener('error', () => res(-1));
    a.load(); setTimeout(() => res(0), 4000);
  }));
  expect(dur).toBeGreaterThan(5);
});

test('plano de 1 ano: box no topo, marcar semana avança e salva progresso', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Passagens da Bíblia em latim"]').click();
  await expect(page.locator('.planobox')).toBeVisible();
  await expect(page.locator('.planoh')).toHaveText('Semana 1 de 52');
  await expect(page.locator('.planoprog')).toContainText('0 de 52');
  // marcar semana como lida -> avança para a semana 2
  await page.locator('[data-act="plan-mark"]').click();
  await expect(page.locator('.planoh')).toHaveText('Semana 2 de 52');
  await expect(page.locator('.planoprog')).toContainText('1 de 52');
  // os quatro encaixes da Liturgia da Palavra aparecem rotulados
  await expect(page.locator('.missslot')).toHaveCount(4);
  const labels = (await page.locator('.missslot .misslbl').allInnerTexts()).map(s => s.toLowerCase());
  expect(labels).toEqual(['1ª leitura', 'salmo', '2ª leitura', 'evangelho']);
  // botão de auto-avanço presente
  await expect(page.locator('[data-act="missa-play"]')).toBeVisible();
  // ver todas e saltar para a semana 44
  await page.locator('[data-act="plan-all"]').click();
  await page.locator('.planowk').nth(43).click();
  await expect(page.locator('.planoh')).toHaveText('Semana 44 de 52');
  // progresso gravado no localStorage (semana atual 44, semana 1 marcada como lida)
  const salvo = await page.evaluate(() => ({
    sem: localStorage.getItem('terco_plano_sem'),
    feitas: localStorage.getItem('terco_plano_feitas'),
  }));
  expect(salvo.sem).toBe('44');
  expect(JSON.parse(salvo.feitas)).toContain(1);
});

test('Evangelho de João: abre o leitor, lê um capítulo com áudio e um só-texto', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Passagens da Bíblia em latim"]').click();
  await page.locator('.joaobox', { hasText: 'São João, em latim' }).click();
  await expect(page.locator('.joaocap')).toHaveCount(21);
  await expect(page.locator('.joadot')).toHaveCount(21); // todos os capítulos com áudio
  // capítulo 1 (com áudio)
  await page.getByText('João 1', { exact: true }).click();
  await expect(page.locator('.litname')).toHaveText('Caput 1');
  await expect(page.locator('.joabody')).toContainText('In principio erat Verbum');
  await expect(page.locator('#joaoplayBtn')).toBeVisible();
  const dur = await page.evaluate(() => new Promise(res => {
    const a = new Audio('audio/lit/joao/joao1.mp3');
    a.addEventListener('loadedmetadata', () => res(a.duration));
    a.addEventListener('error', () => res(-1));
    a.load(); setTimeout(() => res(0), 5000);
  }));
  expect(dur).toBeGreaterThan(60);
  // capítulo 15 agora também tem áudio
  await page.locator('[data-act="joao-back"]').click();
  await page.getByText('João 15', { exact: true }).click();
  await expect(page.locator('.litname')).toHaveText('Caput 15');
  await expect(page.locator('.joabody')).toContainText('Ego sum vitis vera');
  await expect(page.locator('#joaoplayBtn')).toBeVisible();
  const dur15 = await page.evaluate(() => new Promise(res => {
    const a = new Audio('audio/lit/joao/joao15.mp3');
    a.addEventListener('loadedmetadata', () => res(a.duration));
    a.addEventListener('error', () => res(-1));
    a.load(); setTimeout(() => res(0), 5000);
  }));
  expect(dur15).toBeGreaterThan(30);
});

test('Atos dos Apóstolos: card na Liturgia abre os 28 capítulos com áudio', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Passagens da Bíblia em latim"]').click();
  await page.locator('.joaobox', { hasText: 'Atos dos Apóstolos, em latim' }).click();
  await expect(page.locator('.joaocap')).toHaveCount(28);
  await expect(page.locator('.joadot')).toHaveCount(28);
  await page.getByText('Atos 2', { exact: true }).click();
  await expect(page.locator('.litname')).toHaveText('Caput 2');
  await expect(page.locator('.litref')).toContainText('Actus Apostolorum');
  await expect(page.locator('#atosplayBtn')).toBeVisible();
  const dur = await page.evaluate(() => new Promise(res => {
    const a = new Audio('audio/lit/atos/atos2.mp3');
    a.addEventListener('loadedmetadata', () => res(a.duration));
    a.addEventListener('error', () => res(-1));
    a.load(); setTimeout(() => res(0), 5000);
  }));
  expect(dur).toBeGreaterThan(20);
});

test('Ordinário da Missa em latim: abre pela aba Missa e mostra o Cânon Romano', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Ordinário da Missa"]').click();
  await expect(page.locator('.litname')).toHaveText('Ordinário da Missa');
  await expect(page.locator('.ordosec', { hasText: 'Liturgia da Eucaristia' })).toHaveCount(1);
  await expect(page.locator('.ordolap', { hasText: 'HOC EST ENIM CORPUS MEUM' })).toHaveCount(1);
  await expect(page.locator('.ordolap', { hasText: 'Confíteor Deo omnipoténti' })).toHaveCount(1);
  // player único no topo + trechos clicáveis; o mp3 do Confíteor existe
  await expect(page.locator('#ordoallBtn')).toBeVisible();
  await expect(page.locator('.ordorow')).toHaveCount(24);
  const dur = await page.evaluate(() => new Promise(res => {
    const a = new Audio('audio/la/ordo/confiteor.mp3');
    a.addEventListener('loadedmetadata', () => res(a.duration));
    a.addEventListener('error', () => res(-1));
    a.load(); setTimeout(() => res(0), 5000);
  }));
  expect(dur).toBeGreaterThan(20);
});

test('Oração de São Bento: card na Liturgia abre leitor com latim, português e áudio', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Passagens da Bíblia em latim"]').click();
  await page.locator('.joaobox', { hasText: 'Oração de São Bento' }).click();
  await expect(page.locator('.litname')).toHaveText('Oração de São Bento');
  await expect(page.locator('.litla')).toContainText('Crux sacra sit mihi lux');
  await expect(page.locator('.litpt')).toContainText('cruz');
  await expect(page.locator('#bentoplayBtn')).toBeVisible();
  const dur = await page.evaluate(() => new Promise(res => {
    const a = new Audio('audio/la/bento.mp3');
    a.addEventListener('loadedmetadata', () => res(a.duration));
    a.addEventListener('error', () => res(-1));
    a.load(); setTimeout(() => res(0), 5000);
  }));
  expect(dur).toBeGreaterThan(5);
});

test('Aprender: avançar e ouvir tudo são botões distintos', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Aprender a rezar em latim"]').click();
  await page.locator('[data-lset]').first().click();
  // tela de frase: Ouvir, Próxima frase e Ouvir todas as frases são botões distintos
  await expect(page.locator('[data-act="lplay"]')).toBeVisible();
  await expect(page.locator('[data-act="lnext"]')).toBeVisible();
  await expect(page.locator('[data-act="lall"]')).toBeVisible();
});

test('auto-avanço: Tocar a Liturgia da Palavra encadeia 1ª → Salmo → 2ª → Evangelho', async ({ page }) => {
  await page.goto(url);
  await page.locator('.navitem[aria-label="Passagens da Bíblia em latim"]').click();
  // semana 1: 1ª = A Criação, Salmo = Bem-aventurado o homem justo, 2ª = Atos 1, Evangelho = João 1
  await page.locator('[data-act="missa-play"]').click();
  await expect(page.locator('.litname')).toHaveText('A Criação');
  // simula o fim de cada áudio para avançar a playlist.
  // espera o onended estar fiado (missaPlayNow roda num setTimeout após o render) antes de disparar.
  const fireEnded = async () => {
    await page.waitForFunction(() => typeof LAUD !== 'undefined' && LAUD && typeof LAUD.onended === 'function');
    await page.evaluate(() => LAUD.dispatchEvent(new Event('ended')));
  };
  await fireEnded();
  await expect(page.locator('.litname')).toHaveText('Bem-aventurado o homem justo');
  await fireEnded();
  // 2ª leitura: Atos capítulo 1 (leitor de Atos)
  await expect(page.locator('.litref')).toContainText('Actus Apostolorum');
  await expect(page.locator('.litname')).toHaveText('Caput 1');
  await fireEnded();
  // Evangelho: João capítulo 1 (leitor do Evangelho)
  await expect(page.locator('.litref')).toContainText('Evangelium secundum Ioannem');
  await expect(page.locator('.litname')).toHaveText('Caput 1');
  // fim do último: a playlist encerra e a view permanece no Evangelho
  await fireEnded();
  await expect(page.locator('.litref')).toContainText('Evangelium secundum Ioannem');
  const mq = await page.evaluate(() => (typeof MQ === 'undefined' ? 'undef' : MQ));
  expect(mq).toBeNull();
});

test('reza: swipe para a esquerda avança a oração', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Começar o terço' }).click();
  const r = await page.evaluate(() => {
    const app = document.getElementById('app');
    function tev(type, x, y, withTouches){ const t={clientX:x,clientY:y}; const e=new Event(type,{bubbles:true}); e.touches=withTouches?[t]:[]; e.changedTouches=[t]; app.dispatchEvent(e); }
    const before = window.S.i;
    tev('touchstart',320,400,true); tev('touchend',90,406,false);
    const afterLeft = window.S.i;
    tev('touchstart',90,400,true); tev('touchend',320,406,false);
    return { before, afterLeft, afterRight: window.S.i };
  });
  expect(r.afterLeft).toBe(r.before + 1); // swipe ← avança
  expect(r.afterRight).toBe(r.before);    // swipe → volta
});

test('jaculatórias: selecionar uma não joga o scroll pro topo', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  // abre a lista personalizada de jaculatórias
  await page.getByRole('button', { name: /^Personalizado/ }).click();
  await page.locator('[data-act="jac-comCordeiro"]').waitFor();
  // rola a tela de ajustes para baixo
  await page.locator('.scroll').evaluate(el => { el.scrollTop = 400; });
  const before = await page.locator('.scroll').evaluate(el => el.scrollTop);
  expect(before).toBeGreaterThan(100);
  // dispara o clique pelo DOM (sem o auto-scroll que o Playwright faz ao clicar)
  await page.evaluate(() => document.querySelector('[data-act="jac-comCordeiro"]').click());
  await page.waitForTimeout(150);
  const after = await page.locator('.scroll').evaluate(el => el.scrollTop);
  // o bug era voltar pro topo (scrollTop 0); agora mantém a posição
  expect(Math.abs(after - before)).toBeLessThan(60);
});
